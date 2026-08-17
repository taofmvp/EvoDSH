import type { ObjectJsonSchema, JsonSchemaNode } from '@deepseek-ai/dsh-tools'
import { jsonDigest, materializeJson } from '../core/json.js'
import { DSH_RUNTIME_IDENTITY } from '../observer/trajectory.js'
import { PrimitiveCatalog, type ArgumentPolicy } from './catalog.js'

export const G2_REFERENCE_PROVIDER_IDENTITY = 'evodsh-g2-reference-primitives-v1'

const frozenSchema = <T extends JsonSchemaNode>(schema: T): T =>
  materializeJson(schema).value as unknown as T

export const FIXTURE_READ_INPUT_SCHEMA = frozenSchema<ObjectJsonSchema>({
  type: 'object',
  additionalProperties: false,
  properties: { path: { type: 'string' } },
  required: ['path'],
})

export const FIXTURE_READ_OUTPUT_SCHEMA = frozenSchema<JsonSchemaNode>({
  type: 'object',
  additionalProperties: false,
  properties: { path: { type: 'string' }, content: { type: 'string' } },
  required: ['path', 'content'],
})

export const FIXTURE_COUNT_INPUT_SCHEMA = frozenSchema<ObjectJsonSchema>({
  type: 'object',
  additionalProperties: false,
  properties: { content: { type: 'string' } },
  required: ['content'],
})

export const FIXTURE_COUNT_OUTPUT_SCHEMA = frozenSchema<JsonSchemaNode>({
  type: 'object',
  additionalProperties: false,
  properties: { lineCount: { type: 'integer' } },
  required: ['lineCount'],
})

export const workspaceRelativeReadPolicy = Object.freeze({
  id: 'workspace-relative-read-v1',
  validate(value: unknown): readonly string[] {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return ['arguments must be an object']
    const record = value as Record<string, unknown>
    if (Object.keys(record).length !== 1 || typeof record.path !== 'string') return ['arguments must contain only a string path']
    const path = record.path
    if (path.length === 0) return ['path must be non-empty']
    if (path.includes('\0')) return ['path must not contain NUL']
    if (path.includes('\\')) return ['path must use forward slashes']
    if (path.startsWith('/') || /^[A-Za-z]:/u.test(path)) return ['path must be workspace-relative']
    if (path.split('/').some(segment => segment === '' || segment === '.' || segment === '..')) {
      return ['path must be normalized without empty, dot, or parent segments']
    }
    return []
  },
}) satisfies ArgumentPolicy

export const closedObjectPolicy = Object.freeze({
  id: 'closed-object-v1',
  validate: (_value: unknown): readonly string[] => [],
}) satisfies ArgumentPolicy

export function createG2ReferenceCatalog(): PrimitiveCatalog {
  return new PrimitiveCatalog({
    version: 'g2-reference-v1',
    dshIdentity: DSH_RUNTIME_IDENTITY,
    knownCapabilities: ['filesystem.read', 'pure.compute'],
    policies: [workspaceRelativeReadPolicy, closedObjectPolicy],
    entries: [
      {
        toolName: 'fixture_read_text',
        inputSchemaDigest: jsonDigest(FIXTURE_READ_INPUT_SCHEMA),
        outputSchemaDigest: jsonDigest(FIXTURE_READ_OUTPUT_SCHEMA),
        dshIdentity: DSH_RUNTIME_IDENTITY,
        providerIdentity: G2_REFERENCE_PROVIDER_IDENTITY,
        capabilities: ['filesystem.read'],
        argumentPolicyId: workspaceRelativeReadPolicy.id,
        l1Enabled: true,
        kind: 'primitive',
      },
      {
        toolName: 'fixture_count_lines',
        inputSchemaDigest: jsonDigest(FIXTURE_COUNT_INPUT_SCHEMA),
        outputSchemaDigest: jsonDigest(FIXTURE_COUNT_OUTPUT_SCHEMA),
        dshIdentity: DSH_RUNTIME_IDENTITY,
        providerIdentity: G2_REFERENCE_PROVIDER_IDENTITY,
        capabilities: ['pure.compute'],
        argumentPolicyId: closedObjectPolicy.id,
        l1Enabled: true,
        kind: 'primitive',
      },
    ],
  })
}
