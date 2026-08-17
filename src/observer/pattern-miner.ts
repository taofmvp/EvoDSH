import type { NormalizedInvocation } from '../dsh/session-normalizer.js'
import type { Trajectory } from './trajectory.js'
import { jsonDigest, materializeJson } from '../core/json.js'

export const PATTERN_MINER_VERSION = 'pattern-miner-v1'

export interface PatternMiningConfig {
  readonly minLength: number
  readonly maxLength: number
  readonly minOccurrences: number
  readonly minDistinctSessions: number
  readonly excludedTools: readonly string[]
  readonly minerVersion: string
}

export interface PatternOccurrence {
  readonly trajectoryId: string
  readonly sessionId: string
  readonly invocationIndexStart: number
  readonly invocationIndexEnd: number
  readonly sourceStartSeq: number
  readonly sourceEndSeq: number
  readonly callIds: readonly string[]
}

export interface SequentialPattern {
  readonly id: string
  readonly minerVersion: string
  readonly config: PatternMiningConfig
  readonly configDigest: string
  readonly tools: readonly string[]
  readonly occurrences: readonly PatternOccurrence[]
  readonly occurrenceCount: number
  readonly distinctSessionCount: number
}

const isIntegerAtLeast = (value: unknown, minimum: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum

function validateConfig(input: PatternMiningConfig): PatternMiningConfig {
  if (!input || typeof input !== 'object') throw new TypeError('miner config must be an object')
  if (!isIntegerAtLeast(input.minLength, 2) || input.minLength > 8) {
    throw new RangeError('minLength must be an integer from 2 through 8')
  }
  if (!isIntegerAtLeast(input.maxLength, input.minLength) || input.maxLength > 8) {
    throw new RangeError('maxLength must be an integer from minLength through 8')
  }
  if (!isIntegerAtLeast(input.minOccurrences, 1)) throw new RangeError('minOccurrences must be a positive integer')
  if (!isIntegerAtLeast(input.minDistinctSessions, 1)) throw new RangeError('minDistinctSessions must be a positive integer')
  if (!Array.isArray(input.excludedTools) || input.excludedTools.some(tool => typeof tool !== 'string' || tool.length === 0)) {
    throw new TypeError('excludedTools must be an array of non-empty strings')
  }
  if (input.minerVersion !== PATTERN_MINER_VERSION) {
    throw new TypeError(`minerVersion must equal ${PATTERN_MINER_VERSION}`)
  }
  const excludedTools = [...new Set(input.excludedTools)].sort()
  return materializeJson({ ...input, excludedTools }).value as unknown as PatternMiningConfig
}

const compareStrings = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0
const sequenceKey = (sequence: readonly string[]): string => JSON.stringify(sequence)

interface Candidate {
  readonly sequence: readonly string[]
  readonly occurrences: PatternOccurrence[]
}

function addOccurrence(candidates: Map<string, Candidate>, sequence: string[], occurrence: PatternOccurrence): void {
  const key = sequenceKey(sequence)
  const candidate = candidates.get(key)
  if (candidate === undefined) candidates.set(key, { sequence: [...sequence], occurrences: [occurrence] })
  else candidate.occurrences.push(occurrence)
}

function mineTrajectory(trajectory: Trajectory, config: PatternMiningConfig, candidates: Map<string, Candidate>): void {
  const excluded = new Set(config.excludedTools)
  let segment: Array<{ invocation: NormalizedInvocation; index: number }> = []
  const flush = (): void => {
    for (let length = config.minLength; length <= config.maxLength; length += 1) {
      // Greedy left-to-right selection makes evidence non-overlapping per sequence.
      const seen = new Map<string, number>()
      for (let start = 0; start + length <= segment.length; start += 1) {
        const sequence = segment.slice(start, start + length).map(item => item.invocation.toolName)
        const key = sequenceKey(sequence)
        const lastEnd = seen.get(key)
        if (lastEnd !== undefined && start <= lastEnd) continue
        const first = segment[start]
        const last = segment[start + length - 1]
        if (first === undefined || last === undefined) continue
        addOccurrence(candidates, sequence, {
          trajectoryId: trajectory.id,
          sessionId: trajectory.sessionId,
          invocationIndexStart: first.index,
          invocationIndexEnd: last.index,
          sourceStartSeq: first.invocation.sourceStartSeq,
          sourceEndSeq: last.invocation.sourceEndSeq,
          callIds: segment.slice(start, start + length).map(item => item.invocation.callId),
        })
        seen.set(key, start + length - 1)
      }
    }
    segment = []
  }
  trajectory.invocations.forEach((invocation, index) => {
    const generatedOrTransport = invocation.toolName === 'run_code' || invocation.toolName.startsWith('evodsh_')
    if (invocation.outcome !== 'success'
      || !invocation.usableForOrdering
      || generatedOrTransport
      || excluded.has(invocation.toolName)) flush()
    else segment.push({ invocation, index })
  })
  flush()
}

export function mineSequentialPatterns(
  trajectories: readonly Trajectory[],
  inputConfig: PatternMiningConfig,
): readonly SequentialPattern[] {
  const config = validateConfig(inputConfig)
  if (!Array.isArray(trajectories)) throw new TypeError('trajectories must be an array')
  for (const trajectory of trajectories) {
    if (!trajectory || typeof trajectory !== 'object'
      || typeof trajectory.id !== 'string'
      || typeof trajectory.sessionId !== 'string'
      || !Array.isArray(trajectory.invocations)) {
      throw new TypeError('trajectories must contain valid trajectories')
    }
  }
  if (new Set(trajectories.map(trajectory => trajectory.id)).size !== trajectories.length) {
    throw new TypeError('trajectory ids must be unique')
  }
  const candidates = new Map<string, Candidate>()
  for (const trajectory of [...trajectories].sort((a, b) => compareStrings(a.id, b.id))) {
    mineTrajectory(trajectory, config, candidates)
  }
  const patterns: SequentialPattern[] = []
  for (const candidate of candidates.values()) {
    const occurrences = candidate.occurrences
    const sessions = new Set(occurrences.map(occurrence => occurrence.sessionId))
    if (occurrences.length < config.minOccurrences || sessions.size < config.minDistinctSessions) continue
    const evidence = occurrences
      .map(occurrence => ({ ...occurrence, callIds: [...occurrence.callIds] }))
      .sort((a, b) => compareStrings(a.trajectoryId, b.trajectoryId)
        || a.invocationIndexStart - b.invocationIndexStart
        || a.invocationIndexEnd - b.invocationIndexEnd)
    const identity = {
      minerVersion: config.minerVersion,
      config,
      tools: candidate.sequence,
      occurrenceEvidence: evidence,
    }
    const id = jsonDigest(identity)
    const pattern = {
      id,
      minerVersion: config.minerVersion,
      config,
      configDigest: jsonDigest(config),
      tools: [...candidate.sequence],
      occurrences: evidence,
      occurrenceCount: occurrences.length,
      distinctSessionCount: sessions.size,
    }
    patterns.push(materializeJson(pattern).value as unknown as SequentialPattern)
  }
  patterns.sort((a, b) => {
    const sequenceComparison = compareStrings(sequenceKey(a.tools), sequenceKey(b.tools))
    return sequenceComparison !== 0 ? sequenceComparison : compareStrings(a.id, b.id)
  })
  return Object.freeze(patterns)
}

export const createPatternMinerConfig = validateConfig
