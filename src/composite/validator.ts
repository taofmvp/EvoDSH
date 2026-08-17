import {
  assertObjectJsonSchema,
  assertSupportedJsonSchema,
  validateJsonSchemaValue,
  type JsonSchemaNode,
  type ObjectJsonSchema,
  type ToolDefinition,
} from '@deepseek-ai/dsh-tools'
import { jsonDigest, materializeJson, type JsonValue } from '../core/json.js'
import type { Trajectory } from '../observer/trajectory.js'
import { PrimitiveCatalog, type ArgumentPolicy, type PrimitiveCatalogEntry } from './catalog.js'
import type { ArgNode, CompositeStep, CompositeToolSpec } from './types.js'

export const G2_MIN_STEPS = 2
export const G2_MAX_STEPS = 8
export const G2_MAX_MAPPER_DEPTH = 16

const TOOL_NAME_PATTERN = /^evodsh_[a-z][a-z0-9_]{0,54}$/u
const STEP_ID_PATTERN = /^[a-z][a-z0-9_]{0,31}$/u
const PROPOSER_ID_PATTERN = /^[a-z][a-z0-9._-]{0,127}$/u

export interface PatternEvidence {
  readonly id: string
  readonly tools: readonly string[]
  readonly occurrences: readonly {
    readonly trajectoryId: string
    readonly sessionId: string
  }[]
}

export interface PrimitiveBinding {
  readonly definition: ToolDefinition
  readonly providerIdentity: string
}

export interface CompositeValidationContext {
  readonly catalog: PrimitiveCatalog
  readonly patterns: readonly PatternEvidence[]
  readonly trajectories: readonly Trajectory[]
  resolvePrimitive(toolName: string): PrimitiveBinding | undefined
  candidateNameExists(toolName: string): boolean
}

export interface ValidatedStep {
  readonly step: CompositeStep
  readonly entry: PrimitiveCatalogEntry
  readonly policy: ArgumentPolicy
  readonly inputSchema: ObjectJsonSchema
  readonly outputSchema: JsonSchemaNode
}

export class CompositeValidationError extends Error {
  readonly violations: readonly string[]

  constructor(violations: readonly string[]) {
    super(`composite validation failed: ${violations.join('; ')}`)
    this.name = 'CompositeValidationError'
    this.violations = Object.freeze([...violations])
  }
}

const VALIDATION_TOKEN = Symbol('ValidatedCompositeSpec')
const validatedInstances = new WeakSet<object>()

export class ValidatedCompositeSpec {
  readonly spec: CompositeToolSpec
  readonly catalogId: string
  readonly dshIdentity: string
  readonly capabilities: readonly string[]
  readonly steps: readonly ValidatedStep[]

  constructor(
    token: symbol,
    spec: CompositeToolSpec,
    catalog: PrimitiveCatalog,
    capabilities: readonly string[],
    steps: readonly ValidatedStep[],
  ) {
    if (token !== VALIDATION_TOKEN) throw new TypeError('ValidatedCompositeSpec can be created only by validateCompositeSpec')
    this.spec = spec
    this.catalogId = catalog.id
    this.dshIdentity = catalog.dshIdentity
    this.capabilities = Object.freeze([...capabilities])
    this.steps = Object.freeze([...steps])
    validatedInstances.add(this)
    Object.freeze(this)
  }
}

export function assertValidatedComposite(value: ValidatedCompositeSpec): void {
  if (!validatedInstances.has(value)) throw new TypeError('candidate compiler requires validator-owned input')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function exactKeys(record: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(record).sort()
  const expected = [...keys].sort()
  return actual.length === expected.length && actual.every((key, index) => key === expected[index])
}

function stringArray(value: unknown): readonly string[] | undefined {
  if (!Array.isArray(value) || value.some(item => typeof item !== 'string' || item.length === 0)) return undefined
  if (new Set(value).size !== value.length) return undefined
  return Object.freeze([...value])
}

function decodePointer(pointer: string): readonly string[] | undefined {
  if (pointer === '') return []
  if (!pointer.startsWith('/')) return undefined
  const tokens: string[] = []
  for (const rawToken of pointer.slice(1).split('/')) {
    if (/~(?:[^01]|$)/u.test(rawToken)) return undefined
    tokens.push(rawToken.replaceAll('~1', '/').replaceAll('~0', '~'))
  }
  return tokens
}

function parseArgNode(value: unknown, path: string, depth: number, violations: string[]): ArgNode | undefined {
  if (depth > G2_MAX_MAPPER_DEPTH) {
    violations.push(`${path} exceeds mapper depth ${G2_MAX_MAPPER_DEPTH}`)
    return undefined
  }
  if (!isRecord(value) || typeof value.kind !== 'string') {
    violations.push(`${path} must be an ArgNode object`)
    return undefined
  }
  switch (value.kind) {
    case 'literal': {
      if (!exactKeys(value, ['kind', 'value'])) {
        violations.push(`${path} literal has unknown or missing fields`)
        return undefined
      }
      try {
        return Object.freeze({ kind: 'literal', value: materializeJson(value.value).value })
      } catch {
        violations.push(`${path}.value must be lossless JSON`)
        return undefined
      }
    }
    case 'input': {
      if (!exactKeys(value, ['kind', 'pointer']) || typeof value.pointer !== 'string' || decodePointer(value.pointer) === undefined) {
        violations.push(`${path} input pointer is invalid`)
        return undefined
      }
      return Object.freeze({ kind: 'input', pointer: value.pointer })
    }
    case 'step-output': {
      if (!exactKeys(value, ['kind', 'stepId', 'pointer'])
        || typeof value.stepId !== 'string'
        || typeof value.pointer !== 'string'
        || decodePointer(value.pointer) === undefined) {
        violations.push(`${path} step-output reference is invalid`)
        return undefined
      }
      return Object.freeze({ kind: 'step-output', stepId: value.stepId, pointer: value.pointer })
    }
    case 'array': {
      if (!exactKeys(value, ['kind', 'items']) || !Array.isArray(value.items)) {
        violations.push(`${path} array node is invalid`)
        return undefined
      }
      const items = value.items.map((item, index) => parseArgNode(item, `${path}.items[${index}]`, depth + 1, violations))
      if (items.some(item => item === undefined)) return undefined
      return Object.freeze({ kind: 'array', items: Object.freeze(items as ArgNode[]) })
    }
    case 'object': {
      if (!exactKeys(value, ['kind', 'fields']) || !isRecord(value.fields)) {
        violations.push(`${path} object node is invalid`)
        return undefined
      }
      const fields: Record<string, ArgNode> = Object.create(null) as Record<string, ArgNode>
      for (const [key, child] of Object.entries(value.fields)) {
        const parsed = parseArgNode(child, `${path}.fields.${key}`, depth + 1, violations)
        if (parsed !== undefined) fields[key] = parsed
      }
      if (Object.keys(fields).length !== Object.keys(value.fields).length) return undefined
      return Object.freeze({ kind: 'object', fields: Object.freeze(fields) })
    }
    default:
      violations.push(`${path}.kind is not allowed: ${value.kind}`)
      return undefined
  }
}

function resolveSchemaPointer(schema: JsonSchemaNode, pointer: string): JsonSchemaNode | undefined {
  const tokens = decodePointer(pointer)
  if (tokens === undefined) return undefined
  let current: JsonSchemaNode = schema
  for (const token of tokens) {
    if (current.oneOf !== undefined) return undefined
    if (current.type === 'object') {
      const next = current.properties?.[token]
      if (next === undefined) return undefined
      current = next
      continue
    }
    if (current.type === 'array' && /^(?:0|[1-9][0-9]*)$/u.test(token) && current.items !== undefined) {
      current = current.items
      continue
    }
    return undefined
  }
  return current
}

function scalarSchemaAssignable(source: JsonSchemaNode, expected: JsonSchemaNode): boolean {
  if (expected.type === undefined && expected.oneOf === undefined) return true
  if (expected.oneOf !== undefined) return expected.oneOf.some(branch => scalarSchemaAssignable(source, branch))
  if (source.oneOf !== undefined) return source.oneOf.every(branch => scalarSchemaAssignable(branch, expected))
  if (source.type !== expected.type) return false
  if (source.type === 'object' || source.type === 'array') return jsonDigest(source) === jsonDigest(expected)
  if (expected.const !== undefined) return source.const === expected.const
  if (expected.enum !== undefined) {
    if (source.const !== undefined) return expected.enum.includes(source.const)
    return source.enum !== undefined && source.enum.every(value => expected.enum?.includes(value) === true)
  }
  return true
}

function validateNodeAgainstSchema(
  node: ArgNode,
  expected: JsonSchemaNode,
  inputSchema: ObjectJsonSchema,
  priorOutputs: ReadonlyMap<string, JsonSchemaNode>,
  path: string,
): string[] {
  if (expected.oneOf !== undefined) {
    const branchErrors = expected.oneOf.map(branch => validateNodeAgainstSchema(node, branch, inputSchema, priorOutputs, path))
    if (branchErrors.some(errors => errors.length === 0)) return []
    return [`${path} does not satisfy any allowed schema branch`]
  }
  if (node.kind === 'literal') return validateJsonSchemaValue(expected, node.value, path)
  if (node.kind === 'input' || node.kind === 'step-output') {
    const root = node.kind === 'input' ? inputSchema : priorOutputs.get(node.stepId)
    if (root === undefined) return [`${path} references an unavailable or later step: ${node.kind === 'step-output' ? node.stepId : 'input'}`]
    const source = resolveSchemaPointer(root, node.pointer)
    if (source === undefined) return [`${path} pointer does not resolve: ${node.pointer}`]
    return scalarSchemaAssignable(source, expected) ? [] : [`${path} source schema is not assignable to the primitive argument schema`]
  }
  if (node.kind === 'array') {
    if (expected.type !== 'array') return [`${path} builds an array for a non-array schema`]
    const itemSchema = expected.items ?? {}
    return node.items.flatMap((item, index) => validateNodeAgainstSchema(item, itemSchema, inputSchema, priorOutputs, `${path}[${index}]`))
  }
  if (expected.type !== 'object') return [`${path} builds an object for a non-object schema`]
  const properties = expected.properties ?? {}
  const fieldNames = Object.keys(node.fields)
  const required = expected.required ?? []
  const violations: string[] = []
  for (const requiredName of required) {
    if (!(requiredName in node.fields)) violations.push(`${path}.${requiredName} is required`)
  }
  for (const fieldName of fieldNames) {
    const childSchema = properties[fieldName]
    if (childSchema === undefined) {
      if (expected.additionalProperties === false) violations.push(`${path}.${fieldName} is not allowed`)
      else violations.push(`${path}.${fieldName} cannot be statically proven against an open schema`)
      continue
    }
    const child = node.fields[fieldName]
    if (child !== undefined) violations.push(...validateNodeAgainstSchema(child, childSchema, inputSchema, priorOutputs, `${path}.${fieldName}`))
  }
  return violations
}

function constantNodeValue(node: ArgNode): JsonValue | undefined {
  if (node.kind === 'literal') return node.value
  if (node.kind === 'input' || node.kind === 'step-output') return undefined
  if (node.kind === 'array') {
    const items = node.items.map(constantNodeValue)
    return items.some(value => value === undefined) ? undefined : items as JsonValue[]
  }
  const output: Record<string, JsonValue> = Object.create(null) as Record<string, JsonValue>
  for (const [key, child] of Object.entries(node.fields)) {
    const value = constantNodeValue(child)
    if (value === undefined) return undefined
    output[key] = value
  }
  return output
}

function validateEvidence(spec: CompositeToolSpec, context: CompositeValidationContext): string[] {
  const violations: string[] = []
  const selectedPatterns = spec.provenance.patternIds.map(id => context.patterns.find(pattern => pattern.id === id))
  if (selectedPatterns.some(pattern => pattern === undefined)) violations.push('provenance contains an unknown pattern id')
  const tools = spec.steps.map(step => step.primitive)
  for (const pattern of selectedPatterns) {
    if (pattern !== undefined && (pattern.tools.length !== tools.length || pattern.tools.some((tool, index) => tool !== tools[index]))) {
      violations.push(`pattern ${pattern.id} does not match the proposed primitive sequence`)
    }
  }
  const expectedTrajectoryIds = [...new Set(selectedPatterns.flatMap(pattern => pattern?.occurrences.map(item => item.trajectoryId) ?? []))].sort()
  const actualTrajectoryIds = [...spec.provenance.sourceTrajectoryIds].sort()
  if (jsonDigest(expectedTrajectoryIds) !== jsonDigest(actualTrajectoryIds)) {
    violations.push('source trajectory provenance does not exactly match pattern evidence')
  }
  for (const trajectoryId of actualTrajectoryIds) {
    const trajectory = context.trajectories.find(item => item.id === trajectoryId)
    if (trajectory === undefined) {
      violations.push(`unknown source trajectory: ${trajectoryId}`)
    } else if (trajectory.dshIdentity !== context.catalog.dshIdentity) {
      violations.push(`source trajectory DSH identity does not match the catalog: ${trajectoryId}`)
    }
  }
  for (const pattern of selectedPatterns) {
    for (const occurrence of pattern?.occurrences ?? []) {
      const trajectory = context.trajectories.find(item => item.id === occurrence.trajectoryId)
      if (trajectory !== undefined && trajectory.sessionId !== occurrence.sessionId) {
        violations.push(`pattern occurrence session does not match trajectory ${occurrence.trajectoryId}`)
      }
    }
  }
  return violations
}

export function validateCompositeSpec(rawSpec: unknown, context: CompositeValidationContext): ValidatedCompositeSpec {
  const violations: string[] = []
  let raw: unknown
  try {
    raw = materializeJson(rawSpec).value
  } catch {
    throw new CompositeValidationError(['spec must be lossless JSON'])
  }
  if (!isRecord(raw) || !exactKeys(raw, ['schemaVersion', 'tool', 'steps', 'provenance'])) {
    throw new CompositeValidationError(['spec root has unknown or missing fields'])
  }
  if (raw.schemaVersion !== 1) violations.push('schemaVersion must be 1')

  let tool: CompositeToolSpec['tool'] | undefined
  if (!isRecord(raw.tool) || !exactKeys(raw.tool, ['name', 'description', 'inputSchema'])) {
    violations.push('tool metadata has unknown or missing fields')
  } else {
    if (typeof raw.tool.name !== 'string' || !TOOL_NAME_PATTERN.test(raw.tool.name)) {
      violations.push('tool name must match evodsh_[a-z][a-z0-9_]* and be at most 62 characters')
    }
    if (typeof raw.tool.description !== 'string' || raw.tool.description.length === 0 || raw.tool.description.length > 500) {
      violations.push('tool description must contain 1-500 characters')
    }
    try {
      assertObjectJsonSchema(raw.tool.inputSchema)
      if (raw.tool.inputSchema.additionalProperties !== false) violations.push('candidate input schema must be a closed object')
    } catch (error) {
      violations.push(`candidate input schema is invalid: ${error instanceof Error ? error.message : String(error)}`)
    }
    if (typeof raw.tool.name === 'string' && context.candidateNameExists(raw.tool.name)) {
      violations.push(`candidate tool already exists: ${raw.tool.name}`)
    }
    if (typeof raw.tool.name === 'string' && typeof raw.tool.description === 'string' && isRecord(raw.tool.inputSchema)) {
      tool = Object.freeze({
        name: raw.tool.name,
        description: raw.tool.description,
        inputSchema: raw.tool.inputSchema as unknown as ObjectJsonSchema,
      })
    }
  }

  const steps: CompositeStep[] = []
  if (!Array.isArray(raw.steps) || raw.steps.length < G2_MIN_STEPS || raw.steps.length > G2_MAX_STEPS) {
    violations.push(`steps must contain ${G2_MIN_STEPS}-${G2_MAX_STEPS} entries`)
  } else {
    for (const [index, rawStep] of raw.steps.entries()) {
      if (!isRecord(rawStep) || !exactKeys(rawStep, ['id', 'primitive', 'arguments'])) {
        violations.push(`steps[${index}] has unknown or missing fields`)
        continue
      }
      if (typeof rawStep.id !== 'string' || !STEP_ID_PATTERN.test(rawStep.id)) {
        violations.push(`steps[${index}].id is invalid`)
        continue
      }
      if (typeof rawStep.primitive !== 'string' || rawStep.primitive.length === 0) {
        violations.push(`steps[${index}].primitive is invalid`)
        continue
      }
      const argumentsNode = parseArgNode(rawStep.arguments, `steps[${index}].arguments`, 0, violations)
      if (argumentsNode !== undefined) {
        steps.push(Object.freeze({ id: rawStep.id, primitive: rawStep.primitive, arguments: argumentsNode }))
      }
    }
    if (new Set(steps.map(step => step.id)).size !== steps.length) violations.push('step ids must be unique')
  }

  let provenance: CompositeToolSpec['provenance'] | undefined
  if (!isRecord(raw.provenance) || !exactKeys(raw.provenance, ['patternIds', 'proposerId', 'sourceTrajectoryIds'])) {
    violations.push('provenance has unknown or missing fields')
  } else {
    const patternIds = stringArray(raw.provenance.patternIds)
    const trajectoryIds = stringArray(raw.provenance.sourceTrajectoryIds)
    if (patternIds === undefined || patternIds.length === 0) violations.push('provenance patternIds must be non-empty and unique')
    if (trajectoryIds === undefined || trajectoryIds.length === 0) violations.push('provenance sourceTrajectoryIds must be non-empty and unique')
    if (typeof raw.provenance.proposerId !== 'string' || !PROPOSER_ID_PATTERN.test(raw.provenance.proposerId)) {
      violations.push('provenance proposerId is invalid')
    }
    if (patternIds !== undefined && trajectoryIds !== undefined && typeof raw.provenance.proposerId === 'string') {
      provenance = Object.freeze({
        patternIds,
        proposerId: raw.provenance.proposerId,
        sourceTrajectoryIds: trajectoryIds,
      })
    }
  }

  const rawStepCount = Array.isArray(raw.steps) ? raw.steps.length : -1
  if (tool === undefined || provenance === undefined || steps.length !== rawStepCount) {
    throw new CompositeValidationError(violations)
  }
  const spec = Object.freeze({ schemaVersion: 1, tool, steps: Object.freeze(steps), provenance }) satisfies CompositeToolSpec
  violations.push(...validateEvidence(spec, context))

  const validatedSteps: ValidatedStep[] = []
  const priorOutputs = new Map<string, JsonSchemaNode>()
  const capabilities = new Set<string>()
  for (const [index, step] of spec.steps.entries()) {
    const entry = context.catalog.get(step.primitive)
    if (entry === undefined) {
      violations.push(`steps[${index}] uses unknown primitive: ${step.primitive}`)
      continue
    }
    if (!entry.l1Enabled || entry.kind !== 'primitive') {
      violations.push(`steps[${index}] primitive is forbidden for L1: ${step.primitive}`)
      continue
    }
    if (entry.dshIdentity !== context.catalog.dshIdentity) {
      violations.push(`steps[${index}] DSH identity drifted: ${step.primitive}`)
      continue
    }
    const binding = context.resolvePrimitive(step.primitive)
    if (binding === undefined) {
      violations.push(`steps[${index}] primitive is not registered: ${step.primitive}`)
      continue
    }
    if (binding.providerIdentity !== entry.providerIdentity) {
      violations.push(`steps[${index}] provider identity drifted: ${step.primitive}`)
      continue
    }
    let inputSchema: ObjectJsonSchema
    let outputSchema: JsonSchemaNode
    try {
      assertObjectJsonSchema(binding.definition.parameters)
      assertSupportedJsonSchema(binding.definition.output.schema)
      inputSchema = binding.definition.parameters
      outputSchema = binding.definition.output.schema
    } catch (error) {
      violations.push(`steps[${index}] registered schema is invalid: ${error instanceof Error ? error.message : String(error)}`)
      continue
    }
    if (jsonDigest(inputSchema) !== entry.inputSchemaDigest || jsonDigest(outputSchema) !== entry.outputSchemaDigest) {
      violations.push(`steps[${index}] catalog/schema drift detected: ${step.primitive}`)
      continue
    }
    const policy = context.catalog.getPolicy(entry.argumentPolicyId)
    if (policy === undefined) {
      violations.push(`steps[${index}] argument policy is unavailable: ${entry.argumentPolicyId}`)
      continue
    }
    violations.push(...validateNodeAgainstSchema(step.arguments, inputSchema, spec.tool.inputSchema, priorOutputs, `steps[${index}].arguments`))
    const constant = constantNodeValue(step.arguments)
    if (constant !== undefined) {
      for (const policyViolation of policy.validate(constant)) {
        violations.push(`steps[${index}] argument policy denied constant arguments: ${policyViolation}`)
      }
    }
    for (const capability of entry.capabilities) capabilities.add(capability)
    priorOutputs.set(step.id, outputSchema)
    validatedSteps.push(Object.freeze({ step, entry, policy, inputSchema, outputSchema }))
  }

  if (violations.length > 0 || validatedSteps.length !== spec.steps.length) throw new CompositeValidationError(violations)
  return new ValidatedCompositeSpec(VALIDATION_TOKEN, spec, context.catalog, [...capabilities].sort(), validatedSteps)
}
