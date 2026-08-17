import { jsonDigest, materializeJson, type JsonValue } from '../core/json.js'
import type {
  BaselineArtifact,
  CandidateArtifactDescriptor,
  EvaluationSuite,
  TaskCapsule,
} from './artifacts.js'
import {
  asArray,
  asDigest,
  asJsonRecord,
  asRecord,
  asSafeInteger,
  assertCondition,
  assertIdentity,
  exactKeys,
} from './validation.js'

export type EvaluationArm = 'baseline' | 'candidate'

export interface ExpectedRun {
  readonly ordinal: number
  readonly capsuleId: string
  readonly repetition: number
  readonly arm: EvaluationArm
}

export interface ComparisonPlan {
  readonly schemaVersion: 1
  readonly planId: string
  readonly suiteId: string
  readonly baselineId: string
  readonly candidateId: string
  readonly candidateArtifactDigest: string
  readonly commonFingerprint: string
  readonly expectedRuns: readonly ExpectedRun[]
}

export interface ComparisonPlanInputs {
  readonly suite: EvaluationSuite
  readonly capsules: readonly TaskCapsule[]
  readonly baseline: BaselineArtifact
  readonly candidate: CandidateArtifactDescriptor
}

function materialized<T>(value: unknown): T {
  return materializeJson(value).value as unknown as T
}

function deriveExpectedRuns(suite: EvaluationSuite): ExpectedRun[] {
  const expected: ExpectedRun[] = []
  let ordinal = 0
  for (let repetition = 0; repetition < suite.repetitions; repetition += 1) {
    const arms: readonly EvaluationArm[] = repetition % 2 === 0
      ? ['baseline', 'candidate']
      : ['candidate', 'baseline']
    for (const capsuleId of suite.capsuleIds) {
      for (const arm of arms) {
        expected.push({ ordinal, capsuleId, repetition, arm })
        ordinal += 1
      }
    }
  }
  return expected
}

function validateResolvedInputs(inputs: ComparisonPlanInputs): void {
  assertCondition(inputs.capsules.length === inputs.suite.capsuleIds.length, 'resolved capsules do not match suite membership')
  inputs.suite.capsuleIds.forEach((capsuleId, index) => {
    assertCondition(inputs.capsules[index]?.capsuleId === capsuleId, 'resolved capsules do not match suite order')
  })
  assertCondition(inputs.baseline.dshIdentity === inputs.candidate.dshIdentity, 'baseline and candidate DSH identities differ')
  assertCondition(inputs.baseline.catalogId === inputs.candidate.catalogId, 'baseline and candidate catalog identities differ')
  for (const capsule of inputs.capsules) {
    assertCondition(capsule.execution.dshIdentity === inputs.baseline.dshIdentity, `capsule DSH identity differs: ${capsule.capsuleId}`)
    assertCondition(capsule.execution.catalogId === inputs.baseline.catalogId, `capsule catalog identity differs: ${capsule.capsuleId}`)
    assertCondition(capsule.execution.compilerIdentity === inputs.candidate.compilerIdentity, `capsule compiler identity differs: ${capsule.capsuleId}`)
  }
}

export function createComparisonPlan(inputs: ComparisonPlanInputs): ComparisonPlan {
  validateResolvedInputs(inputs)
  const commonFingerprint = jsonDigest({ suite: inputs.suite, capsules: inputs.capsules })
  const semantic = {
    schemaVersion: 1,
    suiteId: inputs.suite.suiteId,
    baselineId: inputs.baseline.baselineId,
    candidateId: inputs.candidate.candidateId,
    candidateArtifactDigest: inputs.candidate.artifactDigest,
    commonFingerprint,
    expectedRuns: deriveExpectedRuns(inputs.suite),
  }
  return parseComparisonPlan({ ...semantic, planId: jsonDigest(semantic) })
}

export function parseComparisonPlan(raw: unknown): ComparisonPlan {
  const record = asJsonRecord(raw, 'comparison plan')
  exactKeys(record, [
    'schemaVersion', 'planId', 'suiteId', 'baselineId', 'candidateId',
    'candidateArtifactDigest', 'commonFingerprint', 'expectedRuns',
  ], 'comparison plan')
  assertCondition(record.schemaVersion === 1, 'comparison plan.schemaVersion must be 1')
  asDigest(record.suiteId, 'comparison plan.suiteId')
  asDigest(record.baselineId, 'comparison plan.baselineId')
  asDigest(record.candidateId, 'comparison plan.candidateId')
  asDigest(record.candidateArtifactDigest, 'comparison plan.candidateArtifactDigest')
  asDigest(record.commonFingerprint, 'comparison plan.commonFingerprint')
  const expectedRuns = asArray(record.expectedRuns, 'comparison plan.expectedRuns')
  assertCondition(expectedRuns.length > 0, 'comparison plan.expectedRuns must not be empty')
  expectedRuns.forEach((item: JsonValue, index: number) => {
    const run = asRecord(item, `comparison plan.expectedRuns[${index}]`)
    exactKeys(run, ['ordinal', 'capsuleId', 'repetition', 'arm'], `comparison plan.expectedRuns[${index}]`)
    assertCondition(asSafeInteger(run.ordinal, `comparison plan.expectedRuns[${index}].ordinal`, 0) === index, 'comparison plan ordinals must be contiguous')
    asDigest(run.capsuleId, `comparison plan.expectedRuns[${index}].capsuleId`)
    asSafeInteger(run.repetition, `comparison plan.expectedRuns[${index}].repetition`, 0)
    assertCondition(run.arm === 'baseline' || run.arm === 'candidate', `comparison plan.expectedRuns[${index}].arm is invalid`)
  })
  assertIdentity(record, 'planId', 'comparison plan')
  return materialized<ComparisonPlan>(record)
}

export function assertComparisonPlanMatches(plan: ComparisonPlan, inputs: ComparisonPlanInputs): void {
  const expected = createComparisonPlan(inputs)
  assertCondition(jsonDigest(plan) === jsonDigest(expected), 'comparison plan does not match resolved artifacts')
}
