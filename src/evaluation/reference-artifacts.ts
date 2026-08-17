import { jsonDigest } from '../core/json.js'
import { parseEvaluationReport, type EvaluationReport } from './report.js'

export const G3_REFERENCE_REPORT_PATH = 'fixtures/reports/g3-reference-report.json'
export const G3_REFERENCE_SUMMARY_PATH = 'fixtures/reports/g3-reference-summary.txt'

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

/** Fail closed when committed reference evidence is absent, malformed, or stale. */
export function assertReferenceArtifactsMatch(
  committedReport: unknown,
  committedSummary: string,
  fresh: ReferenceEvaluationEvidence,
): void {
  let parsedReport: EvaluationReport
  try {
    parsedReport = parseEvaluationReport(committedReport)
  } catch (error) {
    throw new Error(`committed G3 report is invalid: ${error instanceof Error ? error.message : String(error)}`)
  }
  if (jsonDigest(parsedReport) !== jsonDigest(fresh.report)) {
    throw new Error('committed G3 report is stale: fresh evaluation differs')
  }
  if (committedSummary !== formatReferenceSummary(fresh)) {
    throw new Error('committed G3 summary is stale: fresh summary differs')
  }
}
