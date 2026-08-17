import type { Context } from '@deepseek-ai/cordis'
import { CallId } from '@deepseek-ai/dsh-llm'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import { describe, expect, it } from 'vitest'
import {
  FIXTURE_COUNT_INPUT_SCHEMA,
  FIXTURE_COUNT_OUTPUT_SCHEMA,
  FIXTURE_READ_INPUT_SCHEMA,
  FIXTURE_READ_OUTPUT_SCHEMA,
} from '../src/composite/reference-profile.js'
import { createCompiledG3Candidate } from '../src/evaluation/reference-candidate.js'
import { setupToolRuntime } from './g2-testkit.js'

describe('L1 composite cancellation', () => {
  it('propagates cancellation to the active primitive and never starts a later step or returns success', async () => {
    const { candidate } = await createCompiledG3Candidate()
    const ctx = await setupToolRuntime()
    let signalReadStarted: (() => void) | undefined
    const readStarted = new Promise<void>(resolve => { signalReadStarted = resolve })
    let readSettled = false
    let countExecutions = 0
    const definitions: readonly ToolDefinition[] = [
      {
        name: 'fixture_read_text',
        description: 'Cancellation fixture read.',
        parameters: FIXTURE_READ_INPUT_SCHEMA as unknown as Record<string, unknown>,
        output: { schema: FIXTURE_READ_OUTPUT_SCHEMA, render: () => [] },
        async execute(_args, exec) {
          try {
            await new Promise<never>((_resolve, reject) => {
              signalReadStarted?.()
              if (exec.signal.aborted) reject(new Error('nested read cancelled'))
              else exec.signal.addEventListener('abort', () => reject(new Error('nested read cancelled')), { once: true })
            })
          } finally {
            readSettled = true
          }
        },
      },
      {
        name: 'fixture_count_lines',
        description: 'Cancellation fixture count.',
        parameters: FIXTURE_COUNT_INPUT_SCHEMA as unknown as Record<string, unknown>,
        output: { schema: FIXTURE_COUNT_OUTPUT_SCHEMA, render: () => [] },
        async execute() {
          countExecutions += 1
          return { lineCount: 0 }
        },
      },
    ]
    const primitiveFiber = await ctx.plugin({
      name: 'cancellation-primitives',
      inject: ['tools'] as const,
      apply(pluginContext: Context) {
        for (const definition of definitions) pluginContext.tools.register(definition)
      },
    })
    const candidateFiber = await ctx.plugin(candidate.plugin)
    const controller = new AbortController()
    const pending = ctx.tools.execute({
      callId: CallId('g2-candidate-cancel'),
      name: candidate.spec.tool.name,
      arguments: { path: 'notes.txt' },
      signal: controller.signal,
    })
    await readStarted
    controller.abort(new Error('outer cancelled'))
    const result = await pending

    expect(result.isError).toBe(true)
    expect(readSettled).toBe(true)
    expect(countExecutions).toBe(0)

    await candidateFiber.dispose()
    await primitiveFiber.dispose()
    expect(ctx.tools.get(candidate.spec.tool.name)).toBeUndefined()
    expect(ctx.tools.get('fixture_read_text')).toBeUndefined()
    expect(ctx.tools.get('fixture_count_lines')).toBeUndefined()
  })
})
