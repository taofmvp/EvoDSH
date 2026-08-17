import { describe, expect, it, vi } from 'vitest'
import { canonicalJson, jsonDigest, materializeJson } from '../src/core/json.js'

describe('canonical JSON boundary', () => {
  it('canonicalizes object keys and returns a detached deep-frozen value', () => {
    const source = { b: [2, { z: true }], a: 1 }
    const materialized = materializeJson(source)
    source.b[1] = { z: false }

    expect(materialized.canonical).toBe('{"a":1,"b":[2,{"z":true}]}')
    expect(materialized.value).toEqual({ a: 1, b: [2, { z: true }] })
    expect(Object.isFrozen(materialized.value)).toBe(true)
    expect(Object.isFrozen((materialized.value as { b: unknown[] }).b)).toBe(true)
    expect(jsonDigest({ b: 2, a: 1 })).toBe(jsonDigest({ a: 1, b: 2 }))
  })

  it('rejects sparse, decorated, exotic, non-finite, and accessor values', () => {
    const sparse = new Array(2)
    sparse[1] = 'value'
    const decorated = [1]
    Object.defineProperty(decorated, 'hidden', { value: true })
    const getter = vi.fn(() => 'secret')
    const accessor = Object.defineProperty({}, 'value', { enumerable: true, get: getter })
    const arrayGetter = vi.fn(() => 'secret')
    const arrayAccessor: unknown[] = []
    Object.defineProperty(arrayAccessor, '0', { enumerable: true, get: arrayGetter })
    arrayAccessor.length = 1

    expect(() => canonicalJson(sparse)).toThrow(/dense/u)
    expect(() => canonicalJson(decorated)).toThrow(/dense/u)
    expect(() => canonicalJson(new Date())).toThrow(/lossless JSON/u)
    expect(() => canonicalJson(Number.POSITIVE_INFINITY)).toThrow(/finite/u)
    expect(() => canonicalJson(accessor)).toThrow(/data properties/u)
    expect(() => canonicalJson(arrayAccessor)).toThrow(/data properties/u)
    expect(getter).not.toHaveBeenCalled()
    expect(arrayGetter).not.toHaveBeenCalled()
  })
})
