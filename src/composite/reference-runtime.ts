import { Context } from '@deepseek-ai/cordis'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime, { type ToolDefinition, type ToolRunContext } from '@deepseek-ai/dsh-tools'
import { materializeJson } from '../core/json.js'
import {
  FIXTURE_COUNT_INPUT_SCHEMA,
  FIXTURE_COUNT_OUTPUT_SCHEMA,
  FIXTURE_READ_INPUT_SCHEMA,
  FIXTURE_READ_OUTPUT_SCHEMA,
  G2_REFERENCE_PROVIDER_IDENTITY,
} from './reference-profile.js'

const DEFAULT_FILES: Readonly<Record<string, string>> = Object.freeze({
  'docs/alpha.txt': 'alpha\nbeta',
  'docs/beta.txt': 'one\ntwo\nthree',
})

export interface ReferencePrimitiveState {
  readExecutions: number
  countExecutions: number
  readonly definitions: ReadonlyMap<string, ToolDefinition>
}

export interface ReferencePrimitiveRuntimeOptions {
  readonly files?: Readonly<Record<string, string>>
  readonly readFile?: (path: string) => string
  readonly concludeOnCount?: boolean
}

export interface ReferencePrimitiveRuntime {
  readonly state: ReferencePrimitiveState
  readonly definitions: ReadonlyMap<string, ToolDefinition>
}

function createFileReader(options: ReferencePrimitiveRuntimeOptions): (path: string) => string {
  if (options.readFile !== undefined) return options.readFile
  const files = options.files ?? DEFAULT_FILES
  return (path: string): string => {
    const content = files[path]
    if (content === undefined) throw new Error(`fixture path not found: ${path}`)
    return content
  }
}

/**
 * Build the two trusted, fixture-only primitive definitions used by G2/G3.
 * This is deliberately source-owned so public reconstruction never imports test modules.
 */
export function createReferencePrimitiveRuntime(
  options: ReferencePrimitiveRuntimeOptions = {},
): ReferencePrimitiveRuntime {
  const readFile = createFileReader(options)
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
      return materializeJson({ path, content: readFile(path) }).value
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
      if (options.concludeOnCount === true) {
        exec.deferContext(createUserMessage({
          content: [{ type: 'text', text: 'G2 nested context' }],
          source: { kind: 'plugin', plugin: 'g2-reference-primitives' },
        }))
        exec.concludeTurn()
      }
      return { lineCount: content.length === 0 ? 0 : content.split(/\r?\n/u).length }
    },
  }

  definitions.set(readDefinition.name, readDefinition)
  definitions.set(countDefinition.name, countDefinition)
  return Object.freeze({ state, definitions })
}

export async function setupToolRuntime(): Promise<Context> {
  const ctx = new Context()
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolRuntime)
  return ctx
}

export function registerReferencePrimitives(
  ctx: Context,
  files?: Readonly<Record<string, string>>,
  concludeOnCount = false,
): ReferencePrimitiveState {
  const runtime = createReferencePrimitiveRuntime({
    ...(files === undefined ? {} : { files }),
    concludeOnCount,
  })
  for (const definition of runtime.definitions.values()) ctx.tools.register(definition)
  return runtime.state
}

export const referenceProviderIdentity = G2_REFERENCE_PROVIDER_IDENTITY
