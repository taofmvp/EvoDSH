import { jsonDigest, materializeJson } from '../core/json.js'

export type CatalogEntryKind = 'primitive' | 'candidate' | 'transport'

export interface PrimitiveCatalogEntry {
  readonly toolName: string
  readonly inputSchemaDigest: string
  readonly outputSchemaDigest: string
  readonly dshIdentity: string
  readonly providerIdentity: string
  readonly capabilities: readonly string[]
  readonly argumentPolicyId: string
  readonly l1Enabled: boolean
  readonly kind: CatalogEntryKind
}

export interface ArgumentPolicy {
  readonly id: string
  validate(argumentsValue: unknown): readonly string[]
}

export interface PrimitiveCatalogInput {
  readonly version: string
  readonly dshIdentity: string
  readonly knownCapabilities: readonly string[]
  readonly entries: readonly PrimitiveCatalogEntry[]
  readonly policies: readonly ArgumentPolicy[]
}

const DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/u
const ID_PATTERN = /^[a-z][a-z0-9._-]{0,127}$/u

export class PrimitiveCatalog {
  readonly id: string
  readonly version: string
  readonly dshIdentity: string
  readonly knownCapabilities: readonly string[]
  readonly entries: readonly PrimitiveCatalogEntry[]
  readonly policyIds: readonly string[]
  readonly #policies: readonly ArgumentPolicy[]

  constructor(input: PrimitiveCatalogInput) {
    if (!ID_PATTERN.test(input.version)) throw new TypeError('catalog version is invalid')
    if (input.dshIdentity.length === 0) throw new TypeError('catalog DSH identity is required')

    const capabilities = [...new Set(input.knownCapabilities)].sort()
    if (capabilities.length !== input.knownCapabilities.length || capabilities.some(value => !ID_PATTERN.test(value))) {
      throw new TypeError('known capabilities must be unique policy identifiers')
    }
    const policies = input.policies.map(policy => Object.freeze({ id: policy.id, validate: policy.validate }))
    const policyIds = policies.map(policy => policy.id)
    if (new Set(policyIds).size !== policyIds.length || policyIds.some(value => !ID_PATTERN.test(value))) {
      throw new TypeError('argument policy ids must be unique policy identifiers')
    }

    const toolNames = new Set<string>()
    const entries = input.entries.map(rawEntry => {
      const entry = materializeJson(rawEntry).value as unknown as PrimitiveCatalogEntry
      if (toolNames.has(entry.toolName)) throw new TypeError(`duplicate catalog tool: ${entry.toolName}`)
      toolNames.add(entry.toolName)
      if (entry.toolName.length === 0 || entry.providerIdentity.length === 0) {
        throw new TypeError('catalog tool and provider identities are required')
      }
      if (!DIGEST_PATTERN.test(entry.inputSchemaDigest) || !DIGEST_PATTERN.test(entry.outputSchemaDigest)) {
        throw new TypeError(`catalog schema digest is invalid for ${entry.toolName}`)
      }
      if (entry.dshIdentity !== input.dshIdentity) {
        throw new TypeError(`catalog DSH identity mismatch for ${entry.toolName}`)
      }
      if (!policyIds.includes(entry.argumentPolicyId)) {
        throw new TypeError(`unknown argument policy for ${entry.toolName}: ${entry.argumentPolicyId}`)
      }
      for (const capability of entry.capabilities) {
        if (!capabilities.includes(capability)) {
          throw new TypeError(`unknown capability for ${entry.toolName}: ${capability}`)
        }
      }
      return entry
    }).sort((left, right) => left.toolName.localeCompare(right.toolName))

    const descriptor = {
      version: input.version,
      dshIdentity: input.dshIdentity,
      knownCapabilities: capabilities,
      policyIds: [...policyIds].sort(),
      entries,
    }
    this.id = jsonDigest(descriptor)
    this.version = input.version
    this.dshIdentity = input.dshIdentity
    this.knownCapabilities = Object.freeze(capabilities)
    this.entries = Object.freeze(entries)
    this.policyIds = Object.freeze([...policyIds].sort())
    this.#policies = Object.freeze(policies)
    Object.freeze(this)
  }

  get(toolName: string): PrimitiveCatalogEntry | undefined {
    return this.entries.find(entry => entry.toolName === toolName)
  }

  getPolicy(policyId: string): ArgumentPolicy | undefined {
    return this.#policies.find(policy => policy.id === policyId)
  }
}
