import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { CallId, createUserMessage } from '@deepseek-ai/dsh-llm'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime, {
  defineTool,
  type PreToolDecision,
  type ToolExecution,
  type ToolExecutionInput,
  type ToolExecutionResult,
  type ToolExecutionToken,
  type ToolRunContext,
} from '@deepseek-ai/dsh-tools'
import { describe, expect, it, vi } from 'vitest'
import { G1_PROBE_TOOL_NAME, g1ProbePlugin } from '../src/dsh/g1-probe-plugin.js'
import { dispatchNestedTool } from '../src/dsh/tool-runtime-adapter.js'

const signal = new AbortController().signal

async function setup(): Promise<Context> {
  const ctx = new Context()
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolRuntime)
  return ctx
}

describe('DSH ToolRuntime compatibility', () => {
  it('loads, executes, forwards nested semantics, and disposes an external plugin', async () => {
    const ctx = await setup()
    const phases = new Map<string, string[]>()
    const executions = new Map<string, Readonly<ToolExecution>>()
    const record = (phase: string, name: string): void => {
      const names = phases.get(phase) ?? []
      names.push(name)
      phases.set(phase, names)
    }

    ctx.on('tools/pre-execute', async (exec, next) => {
      record('pre', exec.name)
      return next()
    })
    ctx.on('tools/execute', async (exec, next) => {
      record('around', exec.name)
      return next()
    })
    ctx.on('tools/post-execute', async (exec, _result, next) => {
      record('post', exec.name)
      return next()
    })
    ctx.on('tools/result', (exec) => {
      executions.set(exec.name, exec)
    })

    ctx.tools.register(defineTool({
      name: 'g1_leaf',
      description: 'G1 nested leaf.',
      parameters: {
        value: { type: 'string', required: true },
      },
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      async execute(args, exec) {
        exec.deferContext(createUserMessage({
          content: [{ type: 'text', text: 'nested context' }],
          source: { kind: 'plugin', plugin: 'g1-leaf' },
        }))
        exec.concludeTurn()
        return args.value
      },
    }))

    const pluginFiber = await ctx.plugin(g1ProbePlugin, { primitiveName: 'g1_leaf' })
    expect(ctx.tools.get(G1_PROBE_TOOL_NAME)).toBeDefined()

    const result = await ctx.tools.execute({
      callId: CallId('g1-root'),
      name: G1_PROBE_TOOL_NAME,
      arguments: { value: 'ok' },
      signal,
    })

    expect(result).toMatchObject({
      isError: false,
      value: 'ok',
      concludesTurn: true,
      additionalContexts: [{
        content: [{ type: 'text', text: 'nested context' }],
        source: { kind: 'plugin', plugin: 'g1-leaf' },
      }],
    })
    expect(phases.get('pre')).toEqual([G1_PROBE_TOOL_NAME, 'g1_leaf'])
    expect(phases.get('around')).toEqual([G1_PROBE_TOOL_NAME, 'g1_leaf'])
    expect(phases.get('post')).toEqual(['g1_leaf', G1_PROBE_TOOL_NAME])

    const outer = executions.get(G1_PROBE_TOOL_NAME)
    const nested = executions.get('g1_leaf')
    expect(outer).toBeDefined()
    expect(nested).toBeDefined()
    expect(nested?.rootCallId).toBe(outer?.rootCallId)
    expect(nested?.parent).toBe(outer?.token)
    expect(nested?.signal).toBe(outer?.signal)

    await pluginFiber.dispose()
    expect(ctx.tools.get(G1_PROBE_TOOL_NAME)).toBeUndefined()
    expect(ctx.tools.get('g1_leaf')).toBeDefined()
  })

  it('does not convert a nested policy denial into success', async () => {
    const ctx = await setup()
    let leafExecutions = 0

    ctx.tools.register(defineTool({
      name: 'denied_leaf',
      description: 'Must not run after policy denial.',
      parameters: {
        value: { type: 'string', required: true },
      },
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      async execute(args) {
        leafExecutions += 1
        return args.value
      },
    }))
    ctx.on('tools/pre-execute', async (exec, next): Promise<PreToolDecision> =>
      exec.name === 'denied_leaf'
        ? { kind: 'deny', reason: 'G1 policy denial' }
        : next())
    await ctx.plugin(g1ProbePlugin, { primitiveName: 'denied_leaf' })

    const result = await ctx.tools.execute({
      callId: CallId('g1-denied'),
      name: G1_PROBE_TOOL_NAME,
      arguments: { value: 'must-not-run' },
      signal,
    })

    expect(result.isError).toBe(true)
    expect(result.error?.message).toContain('G1 policy denial')
    expect(leafExecutions).toBe(0)
  })

  it('propagates an agent and forwards only authoritative successful conclusion', async () => {
    const agent = { marker: 'agent' } as unknown as Agent
    const token = Symbol('outer') as ToolExecutionToken
    const deferred = vi.fn()
    const conclude = vi.fn()
    const context = createUserMessage({
      content: [{ type: 'text', text: 'forwarded' }],
      source: { kind: 'plugin', plugin: 'unit' },
    })
    const outer = {
      callId: CallId('outer'),
      rootCallId: CallId('root'),
      name: 'outer',
      arguments: {},
      agent,
      signal,
      token,
      deferContext: deferred,
      concludeTurn: conclude,
    } satisfies ToolRunContext
    const execute = vi.fn<(input: ToolExecutionInput) => Promise<ToolExecutionResult>>()
      .mockResolvedValue({
        isError: false,
        value: 'value',
        content: [{ type: 'text', text: 'value' }],
        additionalContexts: [context],
        concludesTurn: true,
      })

    await dispatchNestedTool({ execute } as Pick<ToolRuntime, 'execute'>, outer, {
      callId: CallId('child'),
      name: 'leaf',
      arguments: { value: true },
    })

    expect(execute).toHaveBeenCalledWith({
      callId: CallId('child'),
      rootCallId: CallId('root'),
      name: 'leaf',
      arguments: { value: true },
      agent,
      parent: token,
      signal,
    })
    expect(deferred).toHaveBeenCalledWith(context)
    expect(conclude).toHaveBeenCalledOnce()
  })
})
