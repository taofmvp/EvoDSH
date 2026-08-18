import type { ObjectJsonSchema, ToolDefinition } from '@deepseek-ai/dsh-tools'
import { materializeJson } from '../core/json.js'
import {
  FIXTURE_COUNT_INPUT_SCHEMA,
  FIXTURE_COUNT_OUTPUT_SCHEMA,
  FIXTURE_READ_INPUT_SCHEMA,
  FIXTURE_READ_OUTPUT_SCHEMA,
  G2_REFERENCE_PROVIDER_IDENTITY,
  workspaceRelativeReadPolicy,
} from '../composite/reference-profile.js'
import { createReferencePrimitiveRuntime } from '../composite/reference-runtime.js'
import type { WorkspaceInstance } from './workspace.js'

export const CODING_REFERENCE_PROVIDER_IDENTITY = 'evodsh-coding-reference-primitives-v1'

const frozenSchema = <T extends ObjectJsonSchema>(schema: T): T =>
  materializeJson(schema).value as unknown as T

export const FIXTURE_REPLACE_INPUT_SCHEMA = frozenSchema({
  type: 'object',
  additionalProperties: false,
  properties: {
    path: { type: 'string' },
    search: { type: 'string' },
    replacement: { type: 'string' },
  },
  required: ['path', 'search', 'replacement'],
})

export const FIXTURE_REPLACE_OUTPUT_SCHEMA = frozenSchema({
  type: 'object',
  additionalProperties: false,
  properties: {
    path: { type: 'string' },
    replacements: { type: 'integer', const: 1 },
  },
  required: ['path', 'replacements'],
})

export const workspaceRelativeReplacePolicy = Object.freeze({
  id: 'workspace-relative-exact-replace-v1',
  validate(value: unknown): readonly string[] {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return ['arguments must be an object']
    const record = value as Record<string, unknown>
    const keys = Object.keys(record).sort()
    if (keys.join(',') !== 'path,replacement,search') return ['arguments must contain only path, search, and replacement']
    const violations = workspaceRelativeReadPolicy.validate({ path: record.path })
    if (violations.length > 0) return violations
    if (typeof record.search !== 'string' || record.search.length === 0) return ['search must be non-empty']
    if (typeof record.replacement !== 'string') return ['replacement must be a string']
    return []
  },
})

export interface CodingPrimitiveWorkspace {
  read(path: string): string
  write(path: string, content: string): void
}

export function createFixtureReplaceTextDefinition(workspace: CodingPrimitiveWorkspace): ToolDefinition {
  return {
    name: 'fixture_replace_text',
    description: 'Replace exactly one literal occurrence in the active in-memory coding fixture.',
    parameters: FIXTURE_REPLACE_INPUT_SCHEMA as unknown as Record<string, unknown>,
    output: {
      schema: FIXTURE_REPLACE_OUTPUT_SCHEMA,
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    async execute(args: unknown) {
      const violations = workspaceRelativeReplacePolicy.validate(args)
      if (violations.length > 0) throw new Error(`argument policy denied: ${violations.join('; ')}`)
      const input = args as Record<string, unknown>
      const path = input.path as string
      const search = input.search as string
      const replacement = input.replacement as string

      const content = workspace.read(path)
      const first = content.indexOf(search)
      if (first < 0) throw new Error('search matched zero occurrences')
      if (content.indexOf(search, first + 1) >= 0) {
        throw new Error('search matched multiple occurrences')
      }
      const updated = `${content.slice(0, first)}${replacement}${content.slice(first + search.length)}`
      workspace.write(path, updated)
      return materializeJson({ path, replacements: 1 }).value
    },
  }
}

export interface CodingReferencePrimitiveRuntime {
  readonly definitions: ReadonlyMap<string, ToolDefinition>
}

export function createCodingReferencePrimitiveRuntime(
  workspace: WorkspaceInstance,
): CodingReferencePrimitiveRuntime {
  const g2 = createReferencePrimitiveRuntime({ readFile: path => workspace.read(path) })
  const definitions = new Map(g2.definitions)
  definitions.set('fixture_replace_text', createFixtureReplaceTextDefinition(workspace))
  return Object.freeze({ definitions })
}

export const CODING_REFERENCE_PRIMITIVE_DESCRIPTORS = Object.freeze([
  {
    name: 'fixture_count_lines',
    providerIdentity: G2_REFERENCE_PROVIDER_IDENTITY,
    inputSchema: FIXTURE_COUNT_INPUT_SCHEMA,
    outputSchema: FIXTURE_COUNT_OUTPUT_SCHEMA,
  },
  {
    name: 'fixture_read_text',
    providerIdentity: G2_REFERENCE_PROVIDER_IDENTITY,
    inputSchema: FIXTURE_READ_INPUT_SCHEMA,
    outputSchema: FIXTURE_READ_OUTPUT_SCHEMA,
  },
  {
    name: 'fixture_replace_text',
    providerIdentity: CODING_REFERENCE_PROVIDER_IDENTITY,
    inputSchema: FIXTURE_REPLACE_INPUT_SCHEMA,
    outputSchema: FIXTURE_REPLACE_OUTPUT_SCHEMA,
  },
])
