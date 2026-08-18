import { Context, type Fiber } from '@deepseek-ai/cordis'
import { CallId } from '@deepseek-ai/dsh-llm'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime, { type ToolExecutionResult } from '@deepseek-ai/dsh-tools'
import { assertCompiledCandidate, type CompiledCandidate } from '../composite/compiler.js'
import { materializeJson, type JsonValue } from '../core/json.js'
import { createCodingReferencePrimitiveRuntime } from './coding-primitives.js'
import type { ArmExecutionContext, ArmExecutionResult, EvaluationArmExecutor } from './runner.js'
import { EvaluationInfrastructureError, EvaluationTaskError } from './runner.js'

export const CODING_REFERENCE_RUNNER_IDENTITY = 'evodsh-l1-coding-runner-v1'
const PRIMITIVES = new Set(['fixture_read_text', 'fixture_count_lines', 'fixture_replace_text'])

function resultError(result: ToolExecutionResult): string {
  return result.isError ? result.error.message : 'unknown tool error'
}

function objectValue(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new EvaluationTaskError('failure', `${label} returned a non-object result`)
  }
  return value as Record<string, unknown>
}

function lineCountFromCandidate(value: unknown): number {
  const root = objectValue(value, 'candidate')
  const steps = root.steps
  if (!Array.isArray(steps)) throw new EvaluationTaskError('failure', 'candidate result has no steps')
  const final = steps.find(item => typeof item === 'object' && item !== null
    && !Array.isArray(item) && (item as Record<string, unknown>).primitive === 'fixture_count_lines')
  const step = objectValue(final, 'candidate count step')
  const output = objectValue(step.value, 'candidate count output')
  if (!Number.isSafeInteger(output.lineCount) || (output.lineCount as number) < 0) {
    throw new EvaluationTaskError('failure', 'candidate count step returned an invalid line count')
  }
  return output.lineCount as number
}

function lineCountFromTool(result: ToolExecutionResult, label: string): number {
  if (result.isError) throw new EvaluationTaskError('failure', `${label}: ${resultError(result)}`)
  const output = objectValue(result.value, label)
  if (!Number.isSafeInteger(output.lineCount) || (output.lineCount as number) < 0) {
    throw new EvaluationTaskError('failure', `${label} returned an invalid line count`)
  }
  return output.lineCount as number
}

function replaceArguments(lineCount: number): JsonValue {
  return materializeJson({
    path: 'src/reference-metadata.ts',
    search: 'export const SOURCE_LINE_COUNT = 0',
    replacement: `export const SOURCE_LINE_COUNT = ${lineCount}`,
  }).value
}

async function executeReplace(ctx: Context, context: ArmExecutionContext, lineCount: number, callId: string): Promise<void> {
  const replaced = await ctx.tools.execute({
    callId: CallId(callId),
    name: 'fixture_replace_text',
    arguments: replaceArguments(lineCount),
    signal: context.signal,
  })
  if (replaced.isError) throw new EvaluationTaskError('failure', resultError(replaced))
  const output = objectValue(replaced.value, 'replace primitive')
  if (output.path !== 'src/reference-metadata.ts' || output.replacements !== 1) {
    throw new EvaluationTaskError('failure', 'replace primitive returned an invalid result')
  }
}

async function executeBaseline(ctx: Context, context: ArmExecutionContext): Promise<JsonValue> {
  context.metrics.recordModelVisibleToolCall({ composite: false })
  const read = await ctx.tools.execute({
    callId: CallId('l1-coding-baseline-read'),
    name: 'fixture_read_text',
    arguments: { path: 'src/reference.ts' },
    signal: context.signal,
  })
  if (read.isError) throw new EvaluationTaskError('failure', resultError(read))
  const readOutput = objectValue(read.value, 'read primitive')
  if (readOutput.path !== 'src/reference.ts' || typeof readOutput.content !== 'string') {
    throw new EvaluationTaskError('failure', 'read primitive returned invalid content')
  }

  context.metrics.recordModelVisibleToolCall({ composite: false })
  const count = await ctx.tools.execute({
    callId: CallId('l1-coding-baseline-count'),
    name: 'fixture_count_lines',
    arguments: { content: readOutput.content },
    signal: context.signal,
  })
  const lineCount = lineCountFromTool(count, 'count primitive')

  context.metrics.recordModelVisibleToolCall({ composite: false })
  await executeReplace(ctx, context, lineCount, 'l1-coding-baseline-replace')
  return materializeJson({ path: 'src/reference-metadata.ts', lineCount }).value
}

async function executeCandidate(ctx: Context, context: ArmExecutionContext, candidate: CompiledCandidate): Promise<JsonValue> {
  context.metrics.recordModelVisibleToolCall({ composite: true })
  const result = await ctx.tools.execute({
    callId: CallId('l1-coding-candidate-composite'),
    name: candidate.spec.tool.name,
    arguments: { path: 'src/reference.ts' },
    signal: context.signal,
  })
  if (result.isError) throw new EvaluationTaskError('failure', resultError(result))
  const lineCount = lineCountFromCandidate(result.value)
  context.metrics.recordModelVisibleToolCall({ composite: false })
  await executeReplace(ctx, context, lineCount, 'l1-coding-candidate-replace')
  return materializeJson({ path: 'src/reference-metadata.ts', lineCount }).value
}

export function createCodingReferenceExecutor(candidate: CompiledCandidate): EvaluationArmExecutor {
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
        const runtime = createCodingReferencePrimitiveRuntime(context.workspace)
        primitiveFiber = await ctx.plugin({
          name: 'evodsh-l1-coding-reference-primitives',
          inject: ['tools'] as const,
          apply(pluginContext: Context) {
            for (const definition of runtime.definitions.values()) pluginContext.tools.register(definition)
          },
        })
        metricsFiber = await ctx.plugin({
          name: 'evodsh-l1-coding-reference-metrics',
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
            || ctx.tools.get('fixture_count_lines') !== undefined
            || ctx.tools.get('fixture_replace_text') !== undefined) {
            cleanupErrors.push('DSH tool registrations did not dispose cleanly')
          }
        }
        await dispose('tools', toolsFiber)
        await dispose('system prompt', systemFiber)
        if (cleanupErrors.length > 0) {
          throw new EvaluationInfrastructureError(`L1 coding DSH cleanup failed: ${cleanupErrors.join('; ')}`)
        }
      }
    },
  })
}
