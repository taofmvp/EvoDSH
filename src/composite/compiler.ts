import type { Context } from '@deepseek-ai/cordis'
import { CallId } from '@deepseek-ai/dsh-llm'
import {
  assertObjectJsonSchema,
  assertSupportedJsonSchema,
  validateJsonSchemaValue,
  type JsonSchemaNode,
  type ToolDefinition,
  type ToolRunContext,
} from '@deepseek-ai/dsh-tools'
import { jsonDigest, materializeJson, type JsonValue } from '../core/json.js'
import { dispatchNestedTool } from '../dsh/tool-runtime-adapter.js'
import type { ArgNode, CompositeSuccess, CompositeStepSuccess } from './types.js'
import {
  assertValidatedComposite,
  type ValidatedCompositeSpec,
  type ValidatedStep,
} from './validator.js'

export const COMPOSITE_COMPILER_VERSION = 'l1-composite-compiler-v1'
const compiledCandidateInstances = new WeakSet<object>()

export const COMPOSITE_OUTPUT_SCHEMA = materializeJson({
  type: 'object',
  additionalProperties: false,
  properties: {
    steps: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          id: { type: 'string' },
          primitive: { type: 'string' },
          value: {},
        },
        required: ['id', 'primitive', 'value'],
      },
    },
    concludedTurn: { type: 'boolean' },
  },
  required: ['steps', 'concludedTurn'],
}).value as unknown as JsonSchemaNode

export interface CompiledCandidate {
  readonly candidateId: string
  readonly artifactDigest: string
  readonly compilerVersion: typeof COMPOSITE_COMPILER_VERSION
  readonly catalogId: string
  readonly dshIdentity: string
  readonly capabilities: readonly string[]
  readonly spec: ValidatedCompositeSpec['spec']
  readonly plugin: Readonly<{
    readonly name: string
    readonly inject: readonly ['tools']
    apply(ctx: Context): void
  }>
}

export function assertCompiledCandidate(candidate: CompiledCandidate): void {
  if (!compiledCandidateInstances.has(candidate)) throw new TypeError('operation requires a compiler-owned candidate')
}

export class CompositeStepError extends Error {
  readonly stepId: string
  readonly primitive: string

  constructor(stepId: string, primitive: string, detail: string) {
    super(`composite step "${stepId}" (${primitive}) failed: ${detail}`)
    this.name = 'CompositeStepError'
    this.stepId = stepId
    this.primitive = primitive
  }
}

function decodePointer(pointer: string): readonly string[] {
  if (pointer === '') return []
  return pointer.slice(1).split('/').map(token => token.replaceAll('~1', '/').replaceAll('~0', '~'))
}

function resolvePointer(value: unknown, pointer: string, label: string): unknown {
  let current = value
  for (const token of decodePointer(pointer)) {
    if (Array.isArray(current) && /^(?:0|[1-9][0-9]*)$/u.test(token)) {
      const index = Number(token)
      if (index >= current.length) throw new Error(`${label} pointer is missing array index ${token}`)
      current = current[index]
      continue
    }
    if (typeof current === 'object' && current !== null && !Array.isArray(current)
      && Object.prototype.hasOwnProperty.call(current, token)) {
      current = (current as Record<string, unknown>)[token]
      continue
    }
    throw new Error(`${label} pointer is missing property ${token}`)
  }
  return current
}

function resolveArguments(
  node: ArgNode,
  input: unknown,
  outputs: ReadonlyMap<string, JsonValue>,
): JsonValue {
  if (node.kind === 'literal') return node.value
  if (node.kind === 'input') return materializeJson(resolvePointer(input, node.pointer, 'input')).value
  if (node.kind === 'step-output') {
    const output = outputs.get(node.stepId)
    if (output === undefined) throw new Error(`step output is unavailable: ${node.stepId}`)
    return materializeJson(resolvePointer(output, node.pointer, `step ${node.stepId}`)).value
  }
  if (node.kind === 'array') return materializeJson(node.items.map(item => resolveArguments(item, input, outputs))).value
  const fields: Record<string, JsonValue> = Object.create(null) as Record<string, JsonValue>
  for (const [name, child] of Object.entries(node.fields)) fields[name] = resolveArguments(child, input, outputs)
  return materializeJson(fields).value
}

function assertRuntimeBinding(ctx: Context, step: ValidatedStep, exec: ToolRunContext): ToolDefinition {
  const definition = ctx.tools.get(step.step.primitive, exec.agent)
  if (definition === undefined) throw new CompositeStepError(step.step.id, step.step.primitive, 'primitive is no longer registered')
  try {
    assertObjectJsonSchema(definition.parameters)
    assertSupportedJsonSchema(definition.output.schema)
  } catch (error) {
    throw new CompositeStepError(
      step.step.id,
      step.step.primitive,
      `runtime schema is invalid: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
  if (jsonDigest(definition.parameters) !== step.entry.inputSchemaDigest
    || jsonDigest(definition.output.schema) !== step.entry.outputSchemaDigest) {
    throw new CompositeStepError(step.step.id, step.step.primitive, 'runtime schema drifted from the trusted catalog')
  }
  return definition
}

async function executeCandidate(
  ctx: Context,
  candidateId: string,
  validated: ValidatedCompositeSpec,
  args: unknown,
  exec: ToolRunContext,
): Promise<CompositeSuccess> {
  const inputViolations = validateJsonSchemaValue(validated.spec.tool.inputSchema, args, 'arguments')
  if (inputViolations.length > 0) throw new Error(`candidate arguments are invalid: ${inputViolations.join('; ')}`)

  const outputs = new Map<string, JsonValue>()
  const successes: CompositeStepSuccess[] = []
  let concludedTurn = false

  for (const validatedStep of validated.steps) {
    const step = validatedStep.step
    if (exec.signal.aborted) {
      throw new CompositeStepError(step.id, step.primitive, 'outer execution was cancelled before dispatch')
    }
    assertRuntimeBinding(ctx, validatedStep, exec)
    const stepArguments = resolveArguments(step.arguments, args, outputs)
    const schemaViolations = validateJsonSchemaValue(validatedStep.inputSchema, stepArguments, `step ${step.id} arguments`)
    if (schemaViolations.length > 0) {
      throw new CompositeStepError(step.id, step.primitive, schemaViolations.join('; '))
    }
    const policyViolations = validatedStep.policy.validate(stepArguments)
    if (policyViolations.length > 0) {
      throw new CompositeStepError(step.id, step.primitive, `argument policy denied: ${policyViolations.join('; ')}`)
    }

    const nested = await dispatchNestedTool(ctx.tools, exec, {
      callId: CallId(`${String(exec.callId)}:evodsh:${candidateId.slice(7, 19)}:${step.id}`),
      name: step.primitive,
      arguments: stepArguments,
    })
    if (nested.isError) throw new CompositeStepError(step.id, step.primitive, nested.error.message)
    const value = materializeJson(nested.value).value
    outputs.set(step.id, value)
    successes.push(Object.freeze({ id: step.id, primitive: step.primitive, value }))
    if (nested.concludesTurn) {
      concludedTurn = true
      break
    }
  }

  return materializeJson({ steps: successes, concludedTurn }).value as unknown as CompositeSuccess
}

export function compileCandidate(validated: ValidatedCompositeSpec): CompiledCandidate {
  assertValidatedComposite(validated)
  const runtimePlan = validated.steps.map(step => ({
    id: step.step.id,
    primitive: step.step.primitive,
    inputSchemaDigest: step.entry.inputSchemaDigest,
    outputSchemaDigest: step.entry.outputSchemaDigest,
    providerIdentity: step.entry.providerIdentity,
    argumentPolicyId: step.entry.argumentPolicyId,
  }))
  const artifactDigest = jsonDigest({
    compilerVersion: COMPOSITE_COMPILER_VERSION,
    outputSchema: COMPOSITE_OUTPUT_SCHEMA,
    runtimePlan,
  })
  const candidateId = jsonDigest({
    spec: validated.spec,
    compilerVersion: COMPOSITE_COMPILER_VERSION,
    catalogId: validated.catalogId,
    dshIdentity: validated.dshIdentity,
    capabilities: validated.capabilities,
    artifactDigest,
  })

  const plugin = Object.freeze({
    name: `evodsh-candidate-${candidateId.slice(7, 19)}`,
    inject: Object.freeze(['tools'] as const),
    apply(ctx: Context): void {
      const definition: ToolDefinition = Object.freeze({
        name: validated.spec.tool.name,
        description: validated.spec.tool.description,
        parameters: validated.spec.tool.inputSchema as unknown as Record<string, unknown>,
        output: Object.freeze({
          schema: COMPOSITE_OUTPUT_SCHEMA,
          render: (_args: unknown, value: JsonValue) => [{ type: 'text' as const, text: JSON.stringify(value) }],
        }),
        execute: (args: unknown, exec: ToolRunContext) => executeCandidate(ctx, candidateId, validated, args, exec),
      })
      ctx.tools.register(definition)
    },
  })

  const candidate = Object.freeze({
    candidateId,
    artifactDigest,
    compilerVersion: COMPOSITE_COMPILER_VERSION,
    catalogId: validated.catalogId,
    dshIdentity: validated.dshIdentity,
    capabilities: validated.capabilities,
    spec: validated.spec,
    plugin,
  })
  compiledCandidateInstances.add(candidate)
  return candidate
}
