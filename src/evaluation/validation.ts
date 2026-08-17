import { jsonDigest, materializeJson, type JsonValue } from '../core/json.js'

export const DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/u
export const POLICY_ID_PATTERN = /^[a-z][a-z0-9._-]{0,127}$/u

export class EvaluationArtifactError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EvaluationArtifactError'
  }
}

export function fail(message: string): never {
  throw new EvaluationArtifactError(message)
}

export function assertCondition(condition: unknown, message: string): asserts condition {
  if (!condition) fail(message)
}

export function asJsonRecord(raw: unknown, label: string): Record<string, JsonValue> {
  let detached: JsonValue
  try {
    detached = materializeJson(raw).value
  } catch (error) {
    fail(`${label} must be lossless JSON: ${error instanceof Error ? error.message : String(error)}`)
  }
  assertCondition(typeof detached === 'object' && detached !== null && !Array.isArray(detached), `${label} must be an object`)
  return detached
}

export function asRecord(value: JsonValue | undefined, label: string): Record<string, JsonValue> {
  assertCondition(typeof value === 'object' && value !== null && !Array.isArray(value), `${label} must be an object`)
  return value
}

export function exactKeys(record: Record<string, JsonValue>, expectedKeys: readonly string[], label: string): void {
  const actual = Object.keys(record).sort()
  const expected = [...expectedKeys].sort()
  assertCondition(
    actual.length === expected.length && actual.every((key, index) => key === expected[index]),
    `${label} has unknown or missing fields`,
  )
}

export function asString(value: JsonValue | undefined, label: string, maxLength = 512): string {
  assertCondition(typeof value === 'string' && value.length > 0 && value.length <= maxLength, `${label} must be a non-empty string of at most ${maxLength} characters`)
  return value
}

export function asDigest(value: JsonValue | undefined, label: string): string {
  assertCondition(typeof value === 'string' && DIGEST_PATTERN.test(value), `${label} must be a sha256 digest`)
  return value
}

export function asSafeInteger(value: JsonValue | undefined, label: string, minimum: number): number {
  assertCondition(typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum, `${label} must be a safe integer >= ${minimum}`)
  return value
}

export function asCanonicalTimestamp(value: JsonValue | undefined, label: string): string {
  const timestamp = asString(value, label, 64)
  assertCondition(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/u.test(timestamp), `${label} must be an RFC 3339 UTC instant`)
  assertCondition(Number.isFinite(Date.parse(timestamp)), `${label} is not a valid instant`)
  const normalized = new Date(timestamp).toISOString()
  assertCondition(timestamp === normalized || timestamp === normalized.replace('.000Z', 'Z'), `${label} is not a canonical valid instant`)
  return timestamp
}

export function asArray(value: JsonValue | undefined, label: string): JsonValue[] {
  assertCondition(Array.isArray(value), `${label} must be an array`)
  return value
}

export function asUniqueStringArray(
  value: JsonValue | undefined,
  label: string,
  options: { readonly digest?: boolean; readonly sorted?: boolean; readonly allowEmpty?: boolean } = {},
): string[] {
  const array = asArray(value, label)
  assertCondition(array.every(item => typeof item === 'string' && item.length > 0), `${label} must contain non-empty strings`)
  const strings = array as string[]
  assertCondition(new Set(strings).size === strings.length, `${label} must not contain duplicates`)
  if (options.allowEmpty !== true) assertCondition(strings.length > 0, `${label} must not be empty`)
  if (options.digest === true) assertCondition(strings.every(item => DIGEST_PATTERN.test(item)), `${label} must contain sha256 digests`)
  if (options.sorted === true) {
    const sorted = [...strings].sort()
    assertCondition(strings.every((item, index) => item === sorted[index]), `${label} must be sorted`)
  }
  return strings
}

export function assertIdentity(record: Record<string, JsonValue>, idKey: string, label: string): void {
  const actual = asDigest(record[idKey], `${label}.${idKey}`)
  const semantic = { ...record }
  delete semantic[idKey]
  assertCondition(actual === jsonDigest(semantic), `${label}.${idKey} does not match its content`)
}
