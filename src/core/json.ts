import { createHash } from 'node:crypto'

export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue }

export interface MaterializedJson {
  readonly canonical: string
  readonly value: JsonValue
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const prototype: unknown = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

function canonicalize(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') {
    return JSON.stringify(value)
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('JSON numbers must be finite')
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) {
    if (Object.getOwnPropertySymbols(value).length > 0) throw new TypeError('JSON arrays cannot have symbol keys')
    const names = Object.getOwnPropertyNames(value)
    const expectedNames = new Set(['length'])
    for (let index = 0; index < value.length; index += 1) expectedNames.add(String(index))
    if (names.length !== expectedNames.size || names.some(name => !expectedNames.has(name))) {
      throw new TypeError('JSON arrays must be dense and undecorated')
    }
    const items: string[] = []
    for (let index = 0; index < value.length; index += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index))
      if (descriptor === undefined || !descriptor.enumerable || !('value' in descriptor)) {
        throw new TypeError('JSON array elements must be enumerable data properties')
      }
      items.push(canonicalize(descriptor.value))
    }
    return `[${items.join(',')}]`
  }
  if (isPlainRecord(value)) {
    if (Object.getOwnPropertySymbols(value).length > 0) throw new TypeError('JSON objects cannot have symbol keys')
    const keys = Object.keys(value).sort()
    if (keys.length !== Object.getOwnPropertyNames(value).length) {
      throw new TypeError('JSON object properties must be enumerable')
    }
    return `{${keys.map(key => {
      const descriptor = Object.getOwnPropertyDescriptor(value, key)
      if (descriptor === undefined || !descriptor.enumerable || !('value' in descriptor)) {
        throw new TypeError('JSON object members must be enumerable data properties')
      }
      return `${JSON.stringify(key)}:${canonicalize(descriptor.value)}`
    }).join(',')}}`
  }
  throw new TypeError('value is not lossless JSON')
}

function deepFreeze(value: JsonValue): JsonValue {
  if (Array.isArray(value)) {
    for (const item of value) deepFreeze(item)
    return Object.freeze(value) as unknown as JsonValue
  }
  if (isPlainRecord(value)) {
    for (const item of Object.values(value)) deepFreeze(item as JsonValue)
    return Object.freeze(value) as JsonValue
  }
  return value
}

export function materializeJson(value: unknown): MaterializedJson {
  const canonical = canonicalize(value)
  const detached = JSON.parse(canonical) as JsonValue
  return Object.freeze({ canonical, value: deepFreeze(detached) })
}

export function canonicalJson(value: unknown): string {
  return canonicalize(value)
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

export function jsonDigest(value: unknown): string {
  return `sha256:${sha256Hex(canonicalize(value))}`
}
