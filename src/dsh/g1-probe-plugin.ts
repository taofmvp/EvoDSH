import type { Context } from '@deepseek-ai/cordis'
import { CallId } from '@deepseek-ai/dsh-llm'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { dispatchNestedTool } from './tool-runtime-adapter.js'

export const G1_PROBE_TOOL_NAME = 'evodsh_g1_probe'

export interface G1ProbePluginConfig {
  readonly primitiveName: string
}

export const g1ProbePlugin = {
  name: 'evodsh-g1-probe-plugin',
  inject: ['tools'],
  apply(ctx: Context, config: G1ProbePluginConfig): void {
    ctx.tools.register(defineTool({
      name: G1_PROBE_TOOL_NAME,
      description: 'G1 compatibility probe for one nested primitive dispatch.',
      parameters: {
        value: {
          type: 'string',
          required: true,
          description: 'Value forwarded to the test primitive.',
        },
      },
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      async execute(args, exec) {
        const nested = await dispatchNestedTool(ctx.tools, exec, {
          callId: CallId(`${String(exec.callId)}:evodsh:1`),
          name: config.primitiveName,
          arguments: { value: args.value },
        })
        if (nested.isError) {
          throw new Error(`nested primitive "${config.primitiveName}" failed: ${nested.error.message}`)
        }
        if (typeof nested.value !== 'string') {
          throw new Error(`nested primitive "${config.primitiveName}" returned a non-string probe value`)
        }
        return nested.value
      },
    }))
  },
} as const
