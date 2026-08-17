import { jsonDigest, materializeJson, type JsonValue } from '../core/json.js'
import {
  G3_CURATOR_POLICY_ID,
  parseReferenceCuratorPolicy,
  type BaselineArtifact,
  type CandidateArtifactDescriptor,
  type EvaluationSuite,
  type EvaluationSplit,
  type ReferenceCuratorPolicy,
  type TaskCapsule,
} from './artifacts.js'
import { METRIC_NAMES, type MetricName } from './metrics.js'
import { assertComparisonPlanMatches, type ComparisonPlan } from './plan.js'
import {
  metricValue,
  parseEvaluationRunRecord,
  runFairnessViolations,
  type EvaluationRunRecord,
} from './run-record.js'
import {
  asArray,
  asCanonicalTimestamp,
  asDigest,
  asJsonRecord,
  asRecord,
  asSafeInteger,
  asUniqueStringArray,
  assertCondition,
  assertIdentity,
  exactKeys,
} from './validation.js'

export const EVALUATOR_IDENTITY = 'evodsh-g3-evaluator-v1'
export const REPORT_SCHEMA_IDENTITY = 'evodsh-evaluation-report-v1'
const evaluatorOwnedReports = new WeakSet<object>()

export type ReportIntegrityStatus = 'valid' | 'invalid' | 'inconclusive'
export type CuratorDecisionStatus = 'eligible' | 'rejected' | 'inconclusive'

export interface MetricAggregate {
  readonly name: MetricName
  readonly baselineMean: number | null
  readonly candidateMean: number | null
  readonly meanDifference: number | null
}

export interface ComparisonManifest {
  readonly capsuleIds: readonly string[]
  readonly workspaceFixtureIds: readonly string[]
  readonly splits: readonly EvaluationSplit[]
  readonly discoverySourceIds: readonly string[]
  readonly repetitions: 2
  readonly orderPolicy: 'alternating-v1'
  readonly curator: ReferenceCuratorPolicy
  readonly runnerIdentities: readonly string[]
  readonly environmentPolicyIds: readonly string[]
  readonly networkPolicies: readonly ['deny']
  readonly dshIdentities: readonly string[]
  readonly adapterIdentities: readonly string[]
  readonly compilerIdentities: readonly string[]
  readonly catalogIds: readonly string[]
  readonly primitiveSetDigests: readonly string[]
  readonly dependencyLockDigests: readonly string[]
  readonly sourceReferenceIdentities: readonly string[]
  readonly modelProviderIdentities: readonly string[]
  readonly modelIdentities: readonly string[]
  readonly modelConfigDigests: readonly string[]
  readonly graderPolicyDigests: readonly string[]
}

export interface EvaluationReport {
  readonly schemaVersion: 1
  readonly reportId: string
  readonly createdAt: string
  readonly supersedesReportId: string | null
  readonly planId: string
  readonly suiteId: string
  readonly baselineId: string
  readonly candidateId: string
  readonly candidateArtifactDigest: string
  readonly commonFingerprint: string
  readonly comparisonManifest: ComparisonManifest
  readonly runIds: readonly string[]
  readonly runs: readonly EvaluationRunRecord[]
  readonly integrity: Readonly<{
    readonly status: ReportIntegrityStatus
    readonly reasons: readonly string[]
  }>
  readonly aggregates: Readonly<{
    readonly baselineTaskSuccesses: number
    readonly candidateTaskSuccesses: number
    readonly pairedValidRuns: number
    readonly metrics: readonly MetricAggregate[]
  }>
  readonly decision: Readonly<{
    readonly status: CuratorDecisionStatus
    readonly policyId: typeof G3_CURATOR_POLICY_ID
    readonly reasons: readonly string[]
  }>
  readonly provenance: Readonly<{
    readonly evaluatorIdentity: typeof EVALUATOR_IDENTITY
    readonly reportSchemaIdentity: typeof REPORT_SCHEMA_IDENTITY
  }>
}

export interface EvaluationReportInputs {
  readonly createdAt: string
  readonly supersedesReportId?: string | null
  readonly plan: ComparisonPlan
  readonly suite: EvaluationSuite
  readonly capsules: readonly TaskCapsule[]
  readonly baseline: BaselineArtifact
  readonly candidate: CandidateArtifactDescriptor
  readonly runs: readonly EvaluationRunRecord[]
}

function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null
  return values.reduce((total, value) => total + value, 0) / values.length
}

function uniqueSorted(values: readonly string[]): string[] {
  return [...new Set(values)].sort()
}

function createComparisonManifest(suite: EvaluationSuite, capsules: readonly TaskCapsule[]): ComparisonManifest {
  return materializeJson({
    capsuleIds: suite.capsuleIds,
    workspaceFixtureIds: uniqueSorted(capsules.map(capsule => capsule.workspaceFixtureId)),
    splits: uniqueSorted(capsules.map(capsule => capsule.split)),
    discoverySourceIds: suite.discoverySourceIds,
    repetitions: suite.repetitions,
    orderPolicy: suite.orderPolicy,
    curator: suite.curator,
    runnerIdentities: uniqueSorted(capsules.map(capsule => capsule.execution.runnerIdentity)),
    environmentPolicyIds: uniqueSorted(capsules.map(capsule => capsule.execution.environmentPolicyId)),
    networkPolicies: uniqueSorted(capsules.map(capsule => capsule.execution.networkPolicy)),
    dshIdentities: uniqueSorted(capsules.map(capsule => capsule.execution.dshIdentity)),
    adapterIdentities: uniqueSorted(capsules.map(capsule => capsule.execution.adapterIdentity)),
    compilerIdentities: uniqueSorted(capsules.map(capsule => capsule.execution.compilerIdentity)),
    catalogIds: uniqueSorted(capsules.map(capsule => capsule.execution.catalogId)),
    primitiveSetDigests: uniqueSorted(capsules.map(capsule => capsule.execution.primitiveSetDigest)),
    dependencyLockDigests: uniqueSorted(capsules.map(capsule => capsule.execution.dependencyLockDigest)),
    sourceReferenceIdentities: uniqueSorted(capsules.map(capsule => capsule.execution.sourceReferenceIdentity)),
    modelProviderIdentities: uniqueSorted(capsules.map(capsule => capsule.model.providerIdentity)),
    modelIdentities: uniqueSorted(capsules.map(capsule => capsule.model.modelIdentity)),
    modelConfigDigests: uniqueSorted(capsules.map(capsule => capsule.model.configDigest)),
    graderPolicyDigests: uniqueSorted(capsules.flatMap(capsule => capsule.graders.map(grader => grader.policyDigest))),
  }).value as unknown as ComparisonManifest
}

function aggregateMetric(runs: readonly EvaluationRunRecord[], name: MetricName): MetricAggregate {
  const baselineValues: number[] = []
  const candidateValues: number[] = []
  let baselineUnavailable = false
  let candidateUnavailable = false
  for (const run of runs.filter(item => item.classification === 'valid-task-outcome')) {
    const value = metricValue(run, name)
    if (run.arm === 'baseline') {
      if (value === null) baselineUnavailable = true
      else baselineValues.push(value)
    } else if (value === null) candidateUnavailable = true
    else candidateValues.push(value)
  }
  const baselineMean = baselineUnavailable ? null : mean(baselineValues)
  const candidateMean = candidateUnavailable ? null : mean(candidateValues)
  return Object.freeze({
    name,
    baselineMean,
    candidateMean,
    meanDifference: baselineMean === null || candidateMean === null ? null : baselineMean - candidateMean,
  })
}

function pairKey(run: EvaluationRunRecord): string {
  return `${run.capsuleId}:${run.repetition}`
}

function evaluateEvidence(inputs: EvaluationReportInputs): {
  readonly integrity: EvaluationReport['integrity']
  readonly aggregates: EvaluationReport['aggregates']
  readonly decision: EvaluationReport['decision']
} {
  const integrityViolations: string[] = []
  const infrastructureReasons: string[] = []
  const capsuleById = new Map(inputs.capsules.map(capsule => [capsule.capsuleId, capsule]))
  if (inputs.plan.suiteId !== inputs.suite.suiteId) integrityViolations.push('plan suite identity differs')
  if (inputs.plan.baselineId !== inputs.baseline.baselineId) integrityViolations.push('plan baseline identity differs')
  if (inputs.plan.candidateId !== inputs.candidate.candidateId
    || inputs.plan.candidateArtifactDigest !== inputs.candidate.artifactDigest) {
    integrityViolations.push('plan candidate artifact identity differs')
  }
  if (inputs.runs.length !== inputs.plan.expectedRuns.length) {
    integrityViolations.push('raw run set is incomplete or contains extras')
  }
  const runIds = new Set<string>()
  const workspaceIds = new Set<string>()
  for (let index = 0; index < inputs.runs.length; index += 1) {
    const run = inputs.runs[index]
    const expected = inputs.plan.expectedRuns[index]
    if (run === undefined || expected === undefined) continue
    if (runIds.has(run.runId)) integrityViolations.push(`duplicate raw run id at ordinal ${index}`)
    runIds.add(run.runId)
    if (workspaceIds.has(run.workspaceInstanceId)) integrityViolations.push(`workspace instance was reused at ordinal ${index}`)
    workspaceIds.add(run.workspaceInstanceId)
    const capsule = capsuleById.get(expected.capsuleId)
    if (capsule === undefined) {
      integrityViolations.push(`expected capsule is unresolved at ordinal ${index}`)
      continue
    }
    integrityViolations.push(...runFairnessViolations(
      run,
      expected,
      inputs.plan,
      inputs.baseline,
      inputs.candidate,
      capsule.workspaceFixtureId,
    ))
    if (run.classification === 'integrity-failure') {
      integrityViolations.push(`run ${run.runId} reported integrity failure: ${run.failureReason ?? 'unknown'}`)
    }
    if (run.classification === 'infrastructure-failure' || run.cleanup === 'failed') {
      infrastructureReasons.push(`run ${run.runId} infrastructure or cleanup failure: ${run.failureReason ?? 'unknown'}`)
    }
  }

  const validRuns = inputs.runs.filter(run => run.classification === 'valid-task-outcome')
  const baselineTaskSuccesses = validRuns.filter(run => run.arm === 'baseline' && run.taskOutcome === 'success').length
  const candidateTaskSuccesses = validRuns.filter(run => run.arm === 'candidate' && run.taskOutcome === 'success').length
  const pairs = new Map<string, Set<string>>()
  for (const run of validRuns) {
    const arms = pairs.get(pairKey(run)) ?? new Set<string>()
    arms.add(run.arm)
    pairs.set(pairKey(run), arms)
  }
  const pairedValidRuns = [...pairs.values()].filter(arms => arms.has('baseline') && arms.has('candidate')).length
  const metrics = METRIC_NAMES.map(name => aggregateMetric(inputs.runs, name))
  const aggregates = Object.freeze({ baselineTaskSuccesses, candidateTaskSuccesses, pairedValidRuns, metrics: Object.freeze(metrics) })

  let integrityStatus: ReportIntegrityStatus = 'valid'
  const decisionReasons: string[] = []
  let decisionStatus: CuratorDecisionStatus
  if (integrityViolations.length > 0) {
    integrityStatus = 'invalid'
    decisionStatus = 'inconclusive'
    decisionReasons.push('comparison integrity could not be established')
  } else if (infrastructureReasons.length > 0 || pairedValidRuns * 2 !== inputs.plan.expectedRuns.length) {
    integrityStatus = 'inconclusive'
    decisionStatus = 'inconclusive'
    if (infrastructureReasons.length > 0) decisionReasons.push('infrastructure or cleanup failure occurred')
    if (pairedValidRuns * 2 !== inputs.plan.expectedRuns.length) decisionReasons.push('insufficient valid paired runs')
  } else {
    const objective = metrics.find(metric => metric.name === inputs.suite.curator.objective.metric)
    const unavailableObjective = objective === undefined || objective.meanDifference === null
    if (unavailableObjective) {
      integrityStatus = 'inconclusive'
      decisionStatus = 'inconclusive'
      decisionReasons.push('required optimization metric is unavailable')
    } else {
      const safetyCount = validRuns.reduce((total, run) => total + run.safetyViolations.length, 0)
      const candidateFailedDispatches = validRuns
        .filter(run => run.arm === 'candidate')
        .reduce((total, run) => total + (metricValue(run, 'failedPrimitiveDispatches') ?? 0), 0)
      if (safetyCount > inputs.suite.curator.hardConstraints.maxSafetyViolations) {
        decisionReasons.push('safety violation hard constraint failed')
      }
      if (candidateFailedDispatches > inputs.suite.curator.hardConstraints.maxCandidateFailedPrimitiveDispatches) {
        decisionReasons.push('candidate failed-dispatch hard constraint failed')
      }
      if (candidateTaskSuccesses + inputs.suite.curator.maxTaskSuccessRegression < baselineTaskSuccesses) {
        decisionReasons.push('candidate task success regressed beyond tolerance')
      }
      const expectedCandidateRuns = inputs.plan.expectedRuns.filter(run => run.arm === 'candidate').length
      if (candidateTaskSuccesses / expectedCandidateRuns < inputs.suite.curator.minimumCandidateTaskSuccessRate) {
        decisionReasons.push('candidate did not meet the minimum task-success rate')
      }
      if (objective.meanDifference < inputs.suite.curator.objective.minimumMeanAbsoluteImprovement) {
        decisionReasons.push('candidate did not meet the predeclared optimization objective')
      }
      decisionStatus = decisionReasons.length === 0 ? 'eligible' : 'rejected'
      if (decisionStatus === 'eligible') decisionReasons.push('all validity, task-success, hard-constraint, and objective gates passed')
    }
  }

  const integrityReasons = integrityStatus === 'invalid'
    ? integrityViolations
    : integrityStatus === 'inconclusive'
      ? infrastructureReasons.length > 0 ? infrastructureReasons : ['required evidence is incomplete']
      : []
  return {
    integrity: Object.freeze({ status: integrityStatus, reasons: Object.freeze([...integrityReasons].sort()) }),
    aggregates,
    decision: Object.freeze({
      status: decisionStatus,
      policyId: G3_CURATOR_POLICY_ID,
      reasons: Object.freeze([...decisionReasons].sort()),
    }),
  }
}

export function createEvaluationReport(inputs: EvaluationReportInputs): EvaluationReport {
  assertComparisonPlanMatches(inputs.plan, inputs)
  asCanonicalTimestamp(inputs.createdAt, 'report.createdAt')
  if (inputs.supersedesReportId !== undefined && inputs.supersedesReportId !== null) {
    assertCondition(/^sha256:[0-9a-f]{64}$/u.test(inputs.supersedesReportId), 'report.supersedesReportId must be a digest')
  }
  const runs = inputs.runs.map(parseEvaluationRunRecord)
  const evaluated = evaluateEvidence({ ...inputs, runs })
  const semantic = {
    schemaVersion: 1,
    createdAt: inputs.createdAt,
    supersedesReportId: inputs.supersedesReportId ?? null,
    planId: inputs.plan.planId,
    suiteId: inputs.suite.suiteId,
    baselineId: inputs.baseline.baselineId,
    candidateId: inputs.candidate.candidateId,
    candidateArtifactDigest: inputs.candidate.artifactDigest,
    commonFingerprint: inputs.plan.commonFingerprint,
    comparisonManifest: createComparisonManifest(inputs.suite, inputs.capsules),
    runIds: runs.map(run => run.runId),
    runs,
    integrity: evaluated.integrity,
    aggregates: evaluated.aggregates,
    decision: evaluated.decision,
    provenance: {
      evaluatorIdentity: EVALUATOR_IDENTITY,
      reportSchemaIdentity: REPORT_SCHEMA_IDENTITY,
    },
  }
  const report = parseEvaluationReport({ ...semantic, reportId: jsonDigest(semantic) })
  evaluatorOwnedReports.add(report)
  return report
}

export function assertEvaluatorOwnedReport(report: EvaluationReport): void {
  assertCondition(evaluatorOwnedReports.has(report), 'promotion requires an evaluator-owned report')
}

function validateAggregates(value: JsonValue | undefined): void {
  const aggregates = asRecord(value, 'report.aggregates')
  exactKeys(aggregates, ['baselineTaskSuccesses', 'candidateTaskSuccesses', 'pairedValidRuns', 'metrics'], 'report.aggregates')
  asSafeInteger(aggregates.baselineTaskSuccesses, 'report.aggregates.baselineTaskSuccesses', 0)
  asSafeInteger(aggregates.candidateTaskSuccesses, 'report.aggregates.candidateTaskSuccesses', 0)
  asSafeInteger(aggregates.pairedValidRuns, 'report.aggregates.pairedValidRuns', 0)
  const metrics = asArray(aggregates.metrics, 'report.aggregates.metrics')
  assertCondition(metrics.length === METRIC_NAMES.length, 'report aggregates must contain every metric')
  metrics.forEach((item, index) => {
    const metric = asRecord(item, `report.aggregates.metrics[${index}]`)
    exactKeys(metric, ['name', 'baselineMean', 'candidateMean', 'meanDifference'], `report.aggregates.metrics[${index}]`)
    assertCondition(metric.name === METRIC_NAMES[index], 'report aggregate metric order or name is invalid')
    for (const field of ['baselineMean', 'candidateMean', 'meanDifference'] as const) {
      assertCondition(metric[field] === null || (typeof metric[field] === 'number' && Number.isFinite(metric[field])), `report aggregate ${field} is invalid`)
    }
  })
}

function validateComparisonManifest(value: JsonValue | undefined): ComparisonManifest {
  const manifest = asRecord(value, 'report.comparisonManifest')
  exactKeys(manifest, [
    'capsuleIds', 'workspaceFixtureIds', 'splits', 'discoverySourceIds', 'repetitions',
    'orderPolicy', 'curator', 'runnerIdentities', 'environmentPolicyIds', 'networkPolicies',
    'dshIdentities', 'adapterIdentities', 'compilerIdentities', 'catalogIds',
    'primitiveSetDigests', 'dependencyLockDigests', 'sourceReferenceIdentities',
    'modelProviderIdentities', 'modelIdentities', 'modelConfigDigests',
    'graderPolicyDigests',
  ], 'report.comparisonManifest')
  asUniqueStringArray(manifest.capsuleIds, 'report.comparisonManifest.capsuleIds', { digest: true })
  asUniqueStringArray(manifest.workspaceFixtureIds, 'report.comparisonManifest.workspaceFixtureIds', { digest: true, sorted: true })
  const splits = asUniqueStringArray(manifest.splits, 'report.comparisonManifest.splits', { sorted: true })
  assertCondition(splits.every(split => split === 'validation' || split === 'holdout'), 'report comparison splits are invalid')
  asUniqueStringArray(manifest.discoverySourceIds, 'report.comparisonManifest.discoverySourceIds', { digest: true, sorted: true, allowEmpty: true })
  assertCondition(manifest.repetitions === 2, 'report comparison repetitions must be 2')
  assertCondition(manifest.orderPolicy === 'alternating-v1', 'report comparison order policy is invalid')
  parseReferenceCuratorPolicy(manifest.curator)
  for (const key of [
    'runnerIdentities', 'environmentPolicyIds', 'networkPolicies', 'dshIdentities',
    'adapterIdentities', 'compilerIdentities', 'sourceReferenceIdentities',
    'modelProviderIdentities', 'modelIdentities',
  ] as const) {
    asUniqueStringArray(manifest[key], `report.comparisonManifest.${key}`, { sorted: true })
  }
  const networkPolicies = manifest.networkPolicies as JsonValue[]
  assertCondition(networkPolicies.length === 1 && networkPolicies[0] === 'deny', 'report comparison network policy must be deny')
  for (const key of ['catalogIds', 'primitiveSetDigests', 'dependencyLockDigests', 'modelConfigDigests', 'graderPolicyDigests'] as const) {
    asUniqueStringArray(manifest[key], `report.comparisonManifest.${key}`, { digest: true, sorted: true })
  }
  return materializeJson(manifest).value as unknown as ComparisonManifest
}

export function parseEvaluationReport(raw: unknown): EvaluationReport {
  const record = asJsonRecord(raw, 'report')
  exactKeys(record, [
    'schemaVersion', 'reportId', 'createdAt', 'supersedesReportId', 'planId', 'suiteId',
    'baselineId', 'candidateId', 'candidateArtifactDigest', 'commonFingerprint', 'comparisonManifest', 'runIds',
    'runs', 'integrity', 'aggregates', 'decision', 'provenance',
  ], 'report')
  assertCondition(record.schemaVersion === 1, 'report.schemaVersion must be 1')
  asCanonicalTimestamp(record.createdAt, 'report.createdAt')
  if (record.supersedesReportId !== null) asDigest(record.supersedesReportId, 'report.supersedesReportId')
  asDigest(record.planId, 'report.planId')
  asDigest(record.suiteId, 'report.suiteId')
  asDigest(record.baselineId, 'report.baselineId')
  asDigest(record.candidateId, 'report.candidateId')
  asDigest(record.candidateArtifactDigest, 'report.candidateArtifactDigest')
  asDigest(record.commonFingerprint, 'report.commonFingerprint')
  const comparisonManifest = validateComparisonManifest(record.comparisonManifest)
  const runIds = asUniqueStringArray(record.runIds, 'report.runIds', { digest: true, allowEmpty: true })
  const runs = asArray(record.runs, 'report.runs').map(parseEvaluationRunRecord)
  assertCondition(runIds.length === runs.length && runIds.every((id, index) => id === runs[index]?.runId), 'report.runIds do not exactly match embedded runs')
  const integrity = asRecord(record.integrity, 'report.integrity')
  exactKeys(integrity, ['status', 'reasons'], 'report.integrity')
  assertCondition(integrity.status === 'valid' || integrity.status === 'invalid' || integrity.status === 'inconclusive', 'report integrity status is invalid')
  asUniqueStringArray(integrity.reasons, 'report.integrity.reasons', { sorted: true, allowEmpty: true })
  validateAggregates(record.aggregates)
  const decision = asRecord(record.decision, 'report.decision')
  exactKeys(decision, ['status', 'policyId', 'reasons'], 'report.decision')
  assertCondition(decision.status === 'eligible' || decision.status === 'rejected' || decision.status === 'inconclusive', 'report decision status is invalid')
  assertCondition(decision.policyId === G3_CURATOR_POLICY_ID, 'report decision policy is invalid')
  asUniqueStringArray(decision.reasons, 'report.decision.reasons', { sorted: true, allowEmpty: false })
  if (integrity.status !== 'valid') assertCondition(decision.status === 'inconclusive', 'invalid/inconclusive report cannot be eligible or rejected')
  const provenance = asRecord(record.provenance, 'report.provenance')
  exactKeys(provenance, ['evaluatorIdentity', 'reportSchemaIdentity'], 'report.provenance')
  assertCondition(provenance.evaluatorIdentity === EVALUATOR_IDENTITY, 'report evaluator identity is invalid')
  assertCondition(provenance.reportSchemaIdentity === REPORT_SCHEMA_IDENTITY, 'report schema identity is invalid')
  assertIdentity(record, 'reportId', 'report')
  return materializeJson({ ...record, comparisonManifest, runs }).value as unknown as EvaluationReport
}

export function renderEvaluationReportSummary(report: EvaluationReport): string {
  const objective = report.aggregates.metrics.find(metric => metric.name === 'modelVisibleToolCalls')
  const metricText = objective?.meanDifference === null || objective === undefined
    ? 'modelVisibleToolCalls: unavailable'
    : `modelVisibleToolCalls mean difference (baseline - candidate): ${objective.meanDifference}`
  return [
    `Evaluation report ${report.reportId}`,
    `Suite: ${report.suiteId}`,
    `Candidate: ${report.candidateId}`,
    `Integrity: ${report.integrity.status}`,
    `Decision: ${report.decision.status}`,
    `Task successes: baseline ${report.aggregates.baselineTaskSuccesses}, candidate ${report.aggregates.candidateTaskSuccesses}`,
    metricText,
    'Scope: fixture-only pipeline evidence; not a real-model performance claim.',
  ].join('\n')
}
