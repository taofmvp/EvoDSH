import { describe, expect, it } from 'vitest'
import type { NormalizedInvocation } from '../src/dsh/session-normalizer.js'
import type { Trajectory } from '../src/observer/trajectory.js'
import {
  PATTERN_MINER_VERSION,
  mineSequentialPatterns,
  type PatternMiningConfig,
} from '../src/observer/pattern-miner.js'

const config = (overrides: Partial<PatternMiningConfig> = {}): PatternMiningConfig => ({
  minLength: 2, maxLength: 3, minOccurrences: 2, minDistinctSessions: 2,
  excludedTools: [], minerVersion: PATTERN_MINER_VERSION, ...overrides,
})

const trajectory = (id: string, sessionId: string, tools: string[], unusable = new Set<number>()): Trajectory => ({
  id, version: 'trajectory-v1', sessionId, sourceDigest: 'source',
  source: { kind: 'synthetic-consented', owner: 'test', notice: 'test' },
  dshIdentity: 'dsh-package-family:0.1.0-rc.6', normalizerVersion: 'dsh-rc6-v1',
  redactionPolicyId: 'arguments-digest-only-v1', normalizedDigest: 'normalized', diagnostics: [],
  invocations: tools.map((toolName, index): NormalizedInvocation => ({
    sessionId, callId: `${id}-${index}`, toolName, kind: 'native', sourceStartSeq: index * 2,
    sourceEndSeq: index * 2 + 1, argumentsDigest: 'args', outcome: unusable.has(index) ? 'error' : 'success',
    usableForOrdering: !unusable.has(index),
  })),
})

describe('bounded sequential pattern miner', () => {
  it('requires occurrence and distinct-session support', () => {
    const result = mineSequentialPatterns([
      trajectory('t1', 's1', ['a', 'b', 'a', 'b']),
      trajectory('t2', 's2', ['a', 'b']),
    ], config())
    const pattern = result.find(item => item.tools.join(',') === 'a,b')
    expect(pattern?.occurrenceCount).toBe(3)
    expect(pattern?.distinctSessionCount).toBe(2)
    expect(Object.isFrozen(pattern)).toBe(true)
    expect(Object.isFrozen(pattern?.occurrences)).toBe(true)
  })

  it('does not let retry evidence from one session satisfy support', () => {
    expect(mineSequentialPatterns([trajectory('t1', 's1', ['a', 'b', 'a', 'b'])], config({ minDistinctSessions: 2 }))).toEqual([])
  })

  it('cuts sequences at failed, unusable, and excluded invocations', () => {
    const result = mineSequentialPatterns([
      trajectory('t1', 's1', ['a', 'b', 'failed', 'a', 'x', 'a', 'b'], new Set([2])),
      trajectory('t2', 's2', ['a', 'b']),
    ], config({ excludedTools: ['x'] }))
    expect(result.find(item => item.tools.join(',') === 'b,failed')).toBeUndefined()
    expect(result.find(item => item.tools.join(',') === 'a,x')).toBeUndefined()
    expect(result.find(item => item.tools.join(',') === 'a,b')).toBeDefined()
  })

  it('always cuts transports and generated candidates out of primitive patterns', () => {
    const result = mineSequentialPatterns([
      trajectory('t1', 's1', ['a', 'run_code', 'b', 'evodsh_generated', 'c']),
      trajectory('t2', 's2', ['a', 'run_code', 'b', 'evodsh_generated', 'c']),
    ], config())
    expect(result).toEqual([])
  })

  it('greedily removes overlapping occurrences for each pattern', () => {
    const [pattern] = mineSequentialPatterns([
      trajectory('t1', 's1', ['a', 'a', 'a', 'a']), trajectory('t2', 's2', ['a', 'a']),
    ], config({ minLength: 2, maxLength: 2, minOccurrences: 1, minDistinctSessions: 1 }))
    expect(pattern?.occurrenceCount).toBe(3)
    expect(pattern?.occurrences.map(item => [item.invocationIndexStart, item.invocationIndexEnd])).toEqual([[0, 1], [2, 3], [0, 1]])
  })

  it('changes identity when configuration changes and rejects invalid bounds or duplicate evidence', () => {
    const input = [trajectory('t1', 's1', ['a', 'b']), trajectory('t2', 's2', ['a', 'b'])]
    const first = mineSequentialPatterns(input, config())[0]
    const changed = mineSequentialPatterns(input, config({ minOccurrences: 1 }))[0]
    expect(first?.id).not.toBe(changed?.id)
    expect(() => mineSequentialPatterns(input, config({ minLength: 1 }))).toThrow()
    expect(() => mineSequentialPatterns(input, config({ maxLength: 9 }))).toThrow()
    expect(() => mineSequentialPatterns(input, config({ minerVersion: 'forged-version' }))).toThrow()
    expect(() => mineSequentialPatterns([input[0]!, input[0]!], config())).toThrow(/unique/u)
  })
})
