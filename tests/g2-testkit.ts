import { Context } from '@deepseek-ai/cordis'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime, { type ToolDefinition, type ToolRunContext } from '@deepseek-ai/dsh-tools'
import { materializeJson } from '../src/core/json.js'
import {
  FIXTURE_COUNT_INPUT_SCHEMA,
  FIXTURE_COUNT_OUTPUT_SCHEMA,
  FIXTURE_READ_INPUT_SCHEMA,
  FIXTURE_READ_OUTPUT_SCHEMA,
  G2_REFERENCE_PROVIDER_IDENTITY,
} from '../src/composite/reference-profile.js'

export interface ReferencePrimitiveState {
  readExecutions: number
  countExecutions: number
  readonly definitions: ReadonlyMap<string, ToolDefinition>
}

export async function setupToolRuntime(): Promise<Context> {
  const ctx = new Context()
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolRuntime)
  return ctx
}

export function registerReferencePrimitives(
  ctx: Context,
  files: Readonly<Record<string, string>> = {
    'docs/alpha.txt': 'alpha\nbeta',
    'docs/beta.txt': 'one\ntwo\nthree',
  },
  concludeOnCount = false,
): ReferencePrimitiveState {
  const definitions = new Map<string, ToolDefinition>()
  const state: ReferencePrimitiveState = {
    readExecutions: 0,
    countExecutions: 0,
    definitions,
  }

  const readDefinition: ToolDefinition = {
    name: 'fixture_read_text',
    description: 'Read one text value from the G2 in-memory fixture map.',
    parameters: FIXTURE_READ_INPUT_SCHEMA as unknown as Record<string, unknown>,
    output: {
      schema: FIXTURE_READ_OUTPUT_SCHEMA,
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    async execute(args: unknown) {
      state.readExecutions += 1
      const path = (args as { path: string }).path
      const content = files[path]
      if (content === undefined) throw new Error(`fixture path not found: ${path}`)
      return materializeJson({ path, content }).value
    },
  }
  const countDefinition: ToolDefinition = {
    name: 'fixture_count_lines',
    description: 'Count lines in one G2 fixture text value.',
    parameters: FIXTURE_COUNT_INPUT_SCHEMA as unknown as Record<string, unknown>,
    output: {
      schema: FIXTURE_COUNT_OUTPUT_SCHEMA,
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    async execute(args: unknown, exec: ToolRunContext) {
      state.countExecutions += 1
      const content = (args as { content: string }).content
      if (concludeOnCount) {
        exec.deferContext(createUserMessage({
          content: [{ type: 'text', text: 'G2 nested context' }],
          source: { kind: 'plugin', plugin: 'g2-reference-primitives' },
        }))
        exec.concludeTurn()
      }
      return { lineCount: content.length === 0 ? 0 : content.split(/\r?\n/u).length }
    },
  }

  ctx.tools.register(readDefinition)
  ctx.tools.register(countDefinition)
  definitions.set(readDefinition.name, readDefinition)
  definitions.set(countDefinition.name, countDefinition)
  return state
}

export const referenceProviderIdentity = G2_REFERENCE_PROVIDER_IDENTITY
