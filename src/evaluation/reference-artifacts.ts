import { jsonDigest } from '../core/json.js'
import { parseEvaluationReport, type EvaluationReport } from './report.js'

export const G3_REFERENCE_REPORT_PATH = 'fixtures/reports/g3-reference-report.json'
export const G3_REFERENCE_SUMMARY_PATH = 'fixtures/reports/g3-reference-summary.txt'
export const L1_CODING_REFERENCE_REPORT_PATH = 'fixtures/reports/l1-coding-reference-report.json'
export const L1_CODING_REFERENCE_SUMMARY_PATH = 'fixtures/reports/l1-coding-reference-summary.txt'
export const L1_CODING_MULTICAPSULE_REPORT_PATH = 'fixtures/reports/l1-coding-multicapsule-report.json'
export const L1_CODING_MULTICAPSULE_SUMMARY_PATH = 'fixtures/reports/l1-coding-multicapsule-summary.txt'

export interface ReferenceEvaluationEvidence {
  readonly report: EvaluationReport
  readonly summary: string
}

export function formatReferenceReport(report: EvaluationReport): string {
  return `${JSON.stringify(report, null, 2)}\n`
}

export function formatReferenceSummary(evidence: ReferenceEvaluationEvidence): string {
  return `${evidence.summary}\n`
}

export function renderG4DemoResult(evidence: ReferenceEvaluationEvidence): string {
  return [
    'EvoDSH G4 public reference demo',
    `suite=${evidence.report.suiteId}`,
    `candidate=${evidence.report.candidateId}`,
    `report=${evidence.report.reportId}`,
    `integrity=${evidence.report.integrity.status}`,
    `decision=${evidence.report.decision.status}`,
    'artifacts=current',
    'boundary=deterministic fixture-only pipeline evidence; not real-model or production-performance evidence',
  ].join('\n')
}

function aggregate(evidence: ReferenceEvaluationEvidence, name: string) {
  const metric = evidence.report.aggregates.metrics.find(item => item.name === name)
  if (metric === undefined || metric.baselineMean === null || metric.candidateMean === null) {
    throw new Error(`coding reference aggregate is unavailable: ${name}`)
  }
  return metric
}

export function renderCodingReferenceDemoResult(evidence: ReferenceEvaluationEvidence): string {
  const calls = aggregate(evidence, 'modelVisibleToolCalls')
  const primitives = aggregate(evidence, 'primitiveDispatches')
  return [
    'EvoDSH L1 coding reference demo',
    `suite=${evidence.report.suiteId}`,
    `candidate=${evidence.report.candidateId}`,
    `report=${evidence.report.reportId}`,
    `integrity=${evidence.report.integrity.status}`,
    `decision=${evidence.report.decision.status}`,
    `taskSuccesses=baseline:${evidence.report.aggregates.baselineTaskSuccesses},candidate:${evidence.report.aggregates.candidateTaskSuccesses}`,
    `modelVisibleToolCalls=baseline:${calls.baselineMean},candidate:${calls.candidateMean},difference:${calls.meanDifference}`,
    `primitiveDispatches=baseline:${primitives.baselineMean},candidate:${primitives.candidateMean}`,
    'artifacts=current',
    'boundary=single deterministic in-memory coding fixture; not real-model, generalization, or production-sandbox evidence',
  ].join('\n')
}

export function renderCodingMulticapsuleDemoResult(evidence: ReferenceEvaluationEvidence): string {
  const calls = aggregate(evidence, 'modelVisibleToolCalls')
  const primitives = aggregate(evidence, 'primitiveDispatches')
  return [
    'EvoDSH G5 multi-capsule coding demo',
    `suite=${evidence.report.suiteId}`,
    `candidate=${evidence.report.candidateId}`,
    `report=${evidence.report.reportId}`,
    `capsules=${evidence.report.comparisonManifest.capsuleIds.length}`,
    `splits=${evidence.report.comparisonManifest.splits.join(',')}`,
    `integrity=${evidence.report.integrity.status}`,
    `decision=${evidence.report.decision.status}`,
    `taskSuccesses=baseline:${evidence.report.aggregates.baselineTaskSuccesses},candidate:${evidence.report.aggregates.candidateTaskSuccesses}`,
    `modelVisibleToolCalls=baseline:${calls.baselineMean},candidate:${calls.candidateMean},difference:${calls.meanDifference}`,
    `primitiveDispatches=baseline:${primitives.baselineMean},candidate:${primitives.candidateMean}`,
    'artifacts=current',
    'boundary=three public deterministic in-memory fixtures with a post-candidate holdout; not real-model, statistical-generalization, or production-sandbox evidence',
  ].join('\n')
}

function assertArtifactsMatch(
  label: string,
  committedReport: unknown,
  committedSummary: string,
  fresh: ReferenceEvaluationEvidence,
): void {
  let parsedReport: EvaluationReport
  try {
    parsedReport = parseEvaluationReport(committedReport)
  } catch (error) {
    throw new Error(`committed ${label} report is invalid: ${error instanceof Error ? error.message : String(error)}`)
  }
  if (jsonDigest(parsedReport) !== jsonDigest(fresh.report)) {
    throw new Error(`committed ${label} report is stale: fresh evaluation differs`)
  }
  if (committedSummary !== formatReferenceSummary(fresh)) {
    throw new Error(`committed ${label} summary is stale: fresh summary differs`)
  }
}

/** Fail closed when committed reference evidence is absent, malformed, or stale. */
export function assertReferenceArtifactsMatch(
  committedReport: unknown,
  committedSummary: string,
  fresh: ReferenceEvaluationEvidence,
): void {
  assertArtifactsMatch('G3', committedReport, committedSummary, fresh)
}

/** Fail closed when committed coding evidence is absent, malformed, or stale. */
export function assertCodingReferenceArtifactsMatch(
  committedReport: unknown,
  committedSummary: string,
  fresh: ReferenceEvaluationEvidence,
): void {
  assertArtifactsMatch('L1 coding', committedReport, committedSummary, fresh)
}

/** Fail closed when committed multi-capsule coding evidence is absent, malformed, or stale. */
export function assertCodingMulticapsuleArtifactsMatch(
  committedReport: unknown,
  committedSummary: string,
  fresh: ReferenceEvaluationEvidence,
): void {
  assertArtifactsMatch('G5 multi-capsule coding', committedReport, committedSummary, fresh)
}
