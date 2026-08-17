import { jsonDigest, materializeJson, type JsonValue } from '../core/json.js'
import type { BaselineArtifact, CandidateArtifactDescriptor } from './artifacts.js'
import type { ComparisonPlan, ExpectedRun } from './plan.js'
import {
  METRIC_NAMES,
  REQUIRED_COUNTER_NAMES,
  expectedMetricUnit,
  type MetricName,
  type MetricValue,
} from './metrics.js'
import {
  asArray,
  asDigest,
  asJsonRecord,
  asRecord,
  asSafeInteger,
  asString,
  asUniqueStringArray,
  assertCondition,
  assertIdentity,
  exactKeys,
} from './validation.js'

export type RunClassification = 'valid-task-outcome' | 'infrastructure-failure' | 'integrity-failure'
export type TaskOutcome = 'success' | 'failure' | 'denied' | 'timeout' | 'budget-exhausted'

export interface EvaluationRunRecord {
  readonly schemaVersion: 1
  readonly runId: string
  readonly planId: string
  readonly commonFingerprint: string
  readonly ordinal: number
  readonly capsuleId: string
  readonly repetition: number
  readonly arm: 'baseline' | 'candidate'
  readonly compositionId: string
  readonly workspaceInstanceId: string
  readonly workspaceStartDigest: string
  readonly classification: RunClassification
  readonly taskOutcome: TaskOutcome | null
  readonly graders: readonly Readonly<{
    readonly policyId: string
    readonly passed: boolean
    readonly evidenceDigest: string
  }>[]
  readonly metrics: readonly MetricValue[]
  readonly safetyViolations: readonly string[]
  readonly cleanup: 'passed' | 'failed'
  readonly resultDigest: string | null
  readonly failureReason: string | null
}

export type EvaluationRunRecordInput = Omit<EvaluationRunRecord, 'schemaVersion' | 'runId'>

function validateGraders(value: JsonValue | undefined): void {
  const graders = asArray(value, 'run.graders')
  const ids: string[] = []
  graders.forEach((item, index) => {
    const grader = asRecord(item, `run.graders[${index}]`)
    exactKeys(grader, ['policyId', 'passed', 'evidenceDigest'], `run.graders[${index}]`)
    ids.push(asString(grader.policyId, `run.graders[${index}].policyId`, 128))
    assertCondition(typeof grader.passed === 'boolean', `run.graders[${index}].passed must be boolean`)
    asDigest(grader.evidenceDigest, `run.graders[${index}].evidenceDigest`)
  })
  assertCondition(new Set(ids).size === ids.length, 'run grader policy ids must be unique')
}

function validateMetrics(value: JsonValue | undefined): void {
  const metrics = asArray(value, 'run.metrics')
  assertCondition(metrics.length === METRIC_NAMES.length, 'run.metrics must contain every named metric exactly once')
  const names: MetricName[] = []
  metrics.forEach((item, index) => {
    const metric = asRecord(item, `run.metrics[${index}]`)
    assertCondition(typeof metric.name === 'string' && METRIC_NAMES.includes(metric.name as MetricName), `run.metrics[${index}].name is invalid`)
    const name = metric.name as MetricName
    names.push(name)
    assertCondition(metric.unit === expectedMetricUnit(name), `run metric unit is invalid for ${name}`)
    if (metric.availability === 'available') {
      exactKeys(metric, ['name', 'unit', 'availability', 'value'], `run.metrics[${index}]`)
      asSafeInteger(metric.value, `run metric ${name}.value`, 0)
    } else {
      assertCondition(metric.availability === 'unavailable', `run metric availability is invalid for ${name}`)
      exactKeys(metric, ['name', 'unit', 'availability', 'reason'], `run.metrics[${index}]`)
      asString(metric.reason, `run metric ${name}.reason`, 500)
      assertCondition(!REQUIRED_COUNTER_NAMES.includes(name as (typeof REQUIRED_COUNTER_NAMES)[number]), `required counter cannot be unavailable: ${name}`)
    }
  })
  assertCondition(new Set(names).size === METRIC_NAMES.length, 'run.metrics contains duplicate or missing names')
}

export function parseEvaluationRunRecord(raw: unknown): EvaluationRunRecord {
  const record = asJsonRecord(raw, 'run')
  exactKeys(record, [
    'schemaVersion', 'runId', 'planId', 'commonFingerprint', 'ordinal', 'capsuleId', 'repetition',
    'arm', 'compositionId', 'workspaceInstanceId', 'workspaceStartDigest', 'classification',
    'taskOutcome', 'graders', 'metrics', 'safetyViolations', 'cleanup', 'resultDigest', 'failureReason',
  ], 'run')
  assertCondition(record.schemaVersion === 1, 'run.schemaVersion must be 1')
  asDigest(record.planId, 'run.planId')
  asDigest(record.commonFingerprint, 'run.commonFingerprint')
  asSafeInteger(record.ordinal, 'run.ordinal', 0)
  asDigest(record.capsuleId, 'run.capsuleId')
  asSafeInteger(record.repetition, 'run.repetition', 0)
  assertCondition(record.arm === 'baseline' || record.arm === 'candidate', 'run.arm is invalid')
  asDigest(record.compositionId, 'run.compositionId')
  asDigest(record.workspaceInstanceId, 'run.workspaceInstanceId')
  asDigest(record.workspaceStartDigest, 'run.workspaceStartDigest')
  assertCondition(
    record.classification === 'valid-task-outcome'
      || record.classification === 'infrastructure-failure'
      || record.classification === 'integrity-failure',
    'run.classification is invalid',
  )
  const validOutcome = record.taskOutcome === 'success'
    || record.taskOutcome === 'failure'
    || record.taskOutcome === 'denied'
    || record.taskOutcome === 'timeout'
    || record.taskOutcome === 'budget-exhausted'
  if (record.classification === 'valid-task-outcome') {
    assertCondition(validOutcome, 'valid task run must contain a taskOutcome')
  } else {
    assertCondition(record.taskOutcome === null, 'invalid or infrastructure run must not contain a taskOutcome')
  }
  validateGraders(record.graders)
  validateMetrics(record.metrics)
  asUniqueStringArray(record.safetyViolations, 'run.safetyViolations', { sorted: true, allowEmpty: true })
  assertCondition(record.cleanup === 'passed' || record.cleanup === 'failed', 'run.cleanup is invalid')
  if (record.cleanup === 'failed') assertCondition(record.classification === 'infrastructure-failure', 'cleanup failure must be infrastructure failure')
  if (record.resultDigest !== null) asDigest(record.resultDigest, 'run.resultDigest')
  if (record.failureReason !== null) asString(record.failureReason, 'run.failureReason', 2_000)
  if (record.classification !== 'valid-task-outcome') assertCondition(record.failureReason !== null, 'failed run must contain a failureReason')
  if (record.taskOutcome === 'success') assertCondition(record.resultDigest !== null, 'successful run must contain a resultDigest')
  assertIdentity(record, 'runId', 'run')
  return materializeJson(record).value as unknown as EvaluationRunRecord
}

export function createEvaluationRunRecord(input: EvaluationRunRecordInput): EvaluationRunRecord {
  const semantic = { schemaVersion: 1, ...input }
  return parseEvaluationRunRecord({ ...semantic, runId: jsonDigest(semantic) })
}

export function metricValue(run: EvaluationRunRecord, name: MetricName): number | null {
  const metric = run.metrics.find(item => item.name === name)
  assertCondition(metric !== undefined, `run metric is missing: ${name}`)
  return metric.availability === 'available' ? metric.value : null
}

export function expectedCompositionId(
  expected: ExpectedRun,
  baseline: BaselineArtifact,
  candidate: CandidateArtifactDescriptor,
): string {
  return expected.arm === 'baseline' ? baseline.baselineId : candidate.candidateId
}

export function runFairnessViolations(
  run: EvaluationRunRecord,
  expected: ExpectedRun,
  plan: ComparisonPlan,
  baseline: BaselineArtifact,
  candidate: CandidateArtifactDescriptor,
  expectedWorkspaceFixtureId: string,
): string[] {
  const violations: string[] = []
  if (run.planId !== plan.planId) violations.push(`run ${run.runId} plan identity differs`)
  if (run.commonFingerprint !== plan.commonFingerprint) violations.push(`run ${run.runId} common fingerprint differs`)
  if (run.ordinal !== expected.ordinal || run.capsuleId !== expected.capsuleId
    || run.repetition !== expected.repetition || run.arm !== expected.arm) {
    violations.push(`run ${run.runId} does not match expected ordinal ${expected.ordinal}`)
  }
  if (run.compositionId !== expectedCompositionId(expected, baseline, candidate)) {
    violations.push(`run ${run.runId} composition identity differs`)
  }
  if (run.workspaceStartDigest !== expectedWorkspaceFixtureId) {
    violations.push(`run ${run.runId} workspace starting identity differs`)
  }
  return violations
}
