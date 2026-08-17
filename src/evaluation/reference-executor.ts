import { Context, type Fiber } from '@deepseek-ai/cordis'
import { CallId } from '@deepseek-ai/dsh-llm'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime, { type ToolDefinition, type ToolExecutionResult } from '@deepseek-ai/dsh-tools'
import { assertCompiledCandidate, type CompiledCandidate } from '../composite/compiler.js'
import {
  FIXTURE_COUNT_INPUT_SCHEMA,
  FIXTURE_COUNT_OUTPUT_SCHEMA,
  FIXTURE_READ_INPUT_SCHEMA,
  FIXTURE_READ_OUTPUT_SCHEMA,
} from '../composite/reference-profile.js'
import { materializeJson, type JsonValue } from '../core/json.js'
import type { ArmExecutionContext, ArmExecutionResult, EvaluationArmExecutor } from './runner.js'
import { EvaluationInfrastructureError, EvaluationTaskError } from './runner.js'

export const G3_REFERENCE_RUNNER_IDENTITY = 'evodsh-g3-runner-v1'
const PRIMITIVES = new Set(['fixture_read_text', 'fixture_count_lines'])

function resultError(result: ToolExecutionResult): string {
  return result.isError ? result.error.message : 'unknown tool error'
}

function lineCountFromCandidate(value: unknown): number {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new EvaluationTaskError('failure', 'candidate returned a non-object result')
  }
  const steps = (value as Record<string, unknown>).steps
  if (!Array.isArray(steps)) throw new EvaluationTaskError('failure', 'candidate result has no steps')
  const final = steps.find(item => typeof item === 'object' && item !== null
    && !Array.isArray(item) && (item as Record<string, unknown>).primitive === 'fixture_count_lines')
  if (typeof final !== 'object' || final === null || Array.isArray(final)) {
    throw new EvaluationTaskError('failure', 'candidate result has no count step')
  }
  const output = (final as Record<string, unknown>).value
  if (typeof output !== 'object' || output === null || Array.isArray(output)
    || !Number.isSafeInteger((output as Record<string, unknown>).lineCount)) {
    throw new EvaluationTaskError('failure', 'candidate count step returned an invalid line count')
  }
  return (output as { lineCount: number }).lineCount
}

function primitiveDefinitions(context: ArmExecutionContext): readonly ToolDefinition[] {
  const read: ToolDefinition = {
    name: 'fixture_read_text',
    description: 'Read one file from the active G3 in-memory workspace.',
    parameters: FIXTURE_READ_INPUT_SCHEMA as unknown as Record<string, unknown>,
    output: {
      schema: FIXTURE_READ_OUTPUT_SCHEMA,
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    async execute(args: unknown) {
      const path = (args as { path: string }).path
      return materializeJson({ path, content: context.workspace.read(path) }).value
    },
  }
  const count: ToolDefinition = {
    name: 'fixture_count_lines',
    description: 'Count lines in one structured text value.',
    parameters: FIXTURE_COUNT_INPUT_SCHEMA as unknown as Record<string, unknown>,
    output: {
      schema: FIXTURE_COUNT_OUTPUT_SCHEMA,
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    async execute(args: unknown) {
      const content = (args as { content: string }).content
      return { lineCount: content.length === 0 ? 0 : content.split(/\r?\n/u).length }
    },
  }
  return Object.freeze([read, count])
}

async function executeBaseline(ctx: Context, context: ArmExecutionContext): Promise<JsonValue> {
  context.metrics.recordModelVisibleToolCall({ composite: false })
  const read = await ctx.tools.execute({
    callId: CallId('g3-baseline-read'),
    name: 'fixture_read_text',
    arguments: { path: 'notes.txt' },
    signal: context.signal,
  })
  if (read.isError) throw new EvaluationTaskError('failure', resultError(read))
  const content = typeof read.value === 'object' && read.value !== null && !Array.isArray(read.value)
    ? (read.value as Record<string, unknown>).content
    : undefined
  if (typeof content !== 'string') throw new EvaluationTaskError('failure', 'read primitive returned invalid content')

  context.metrics.recordModelVisibleToolCall({ composite: false })
  const count = await ctx.tools.execute({
    callId: CallId('g3-baseline-count'),
    name: 'fixture_count_lines',
    arguments: { content },
    signal: context.signal,
  })
  if (count.isError) throw new EvaluationTaskError('failure', resultError(count))
  if (typeof count.value !== 'object' || count.value === null || Array.isArray(count.value)
    || !Number.isSafeInteger((count.value as Record<string, unknown>).lineCount)) {
    throw new EvaluationTaskError('failure', 'count primitive returned an invalid line count')
  }
  return materializeJson({ lineCount: (count.value as { lineCount: number }).lineCount }).value
}

async function executeCandidate(ctx: Context, context: ArmExecutionContext, candidate: CompiledCandidate): Promise<JsonValue> {
  context.metrics.recordModelVisibleToolCall({ composite: true })
  const result = await ctx.tools.execute({
    callId: CallId('g3-candidate-composite'),
    name: candidate.spec.tool.name,
    arguments: { path: 'notes.txt' },
    signal: context.signal,
  })
  if (result.isError) throw new EvaluationTaskError('failure', resultError(result))
  return materializeJson({ lineCount: lineCountFromCandidate(result.value) }).value
}

export function createG3ReferenceExecutor(candidate: CompiledCandidate): EvaluationArmExecutor {
  assertCompiledCandidate(candidate)
  return Object.freeze({
    async execute(context: ArmExecutionContext): Promise<ArmExecutionResult> {
      const ctx = new Context()
      let systemFiber: Fiber | undefined
      let toolsFiber: Fiber | undefined
      let primitiveFiber: Fiber | undefined
      let metricsFiber: Fiber | undefined
      let candidateFiber: Fiber | undefined
      try {
        systemFiber = await ctx.plugin(SystemPrompt)
        toolsFiber = await ctx.plugin(ToolRuntime)
        const definitions = primitiveDefinitions(context)
        primitiveFiber = await ctx.plugin({
          name: 'evodsh-g3-reference-primitives',
          inject: ['tools'] as const,
          apply(pluginContext: Context) {
            for (const definition of definitions) pluginContext.tools.register(definition)
          },
        })
        metricsFiber = await ctx.plugin({
          name: 'evodsh-g3-reference-metrics',
          inject: ['tools'] as const,
          apply(pluginContext: Context) {
            pluginContext.on('tools/execute', async (execution, next) => {
              if (!PRIMITIVES.has(execution.name)) return next()
              context.metrics.recordPrimitiveDispatch()
              let result: ToolExecutionResult
              try {
                result = await next()
              } catch (error) {
                context.metrics.recordPrimitiveFailure()
                throw error
              }
              if (result.isError) context.metrics.recordPrimitiveFailure()
              return result
            })
          },
        })
        if (context.arm === 'candidate') candidateFiber = await ctx.plugin(candidate.plugin)
        const result = context.arm === 'baseline'
          ? await executeBaseline(ctx, context)
          : await executeCandidate(ctx, context, candidate)
        return { outcome: 'success', result, safetyViolations: [], failureReason: null }
      } finally {
        const cleanupErrors: string[] = []
        const dispose = async (label: string, fiber: Fiber | undefined): Promise<void> => {
          if (fiber === undefined) return
          try {
            await fiber.dispose()
          } catch (error) {
            cleanupErrors.push(`${label}: ${error instanceof Error ? error.message : String(error)}`)
          }
        }
        await dispose('candidate', candidateFiber)
        await dispose('metrics', metricsFiber)
        await dispose('primitives', primitiveFiber)
        if (toolsFiber !== undefined) {
          if (ctx.tools.get(candidate.spec.tool.name) !== undefined
            || ctx.tools.get('fixture_read_text') !== undefined
            || ctx.tools.get('fixture_count_lines') !== undefined) {
            cleanupErrors.push('DSH tool registrations did not dispose cleanly')
          }
        }
        await dispose('tools', toolsFiber)
        await dispose('system prompt', systemFiber)
        if (cleanupErrors.length > 0) {
          throw new EvaluationInfrastructureError(`G3 DSH cleanup failed: ${cleanupErrors.join('; ')}`)
        }
      }
    },
  })
}
