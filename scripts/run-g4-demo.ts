import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createCompiledG3Candidate } from '../src/evaluation/reference-candidate.js'
import {
  assertCodingMulticapsuleArtifactsMatch,
  assertCodingReferenceArtifactsMatch,
  assertReferenceArtifactsMatch,
  G3_REFERENCE_REPORT_PATH,
  G3_REFERENCE_SUMMARY_PATH,
  L1_CODING_REFERENCE_REPORT_PATH,
  L1_CODING_REFERENCE_SUMMARY_PATH,
  L1_CODING_MULTICAPSULE_REPORT_PATH,
  L1_CODING_MULTICAPSULE_SUMMARY_PATH,
  renderCodingMulticapsuleDemoResult,
  renderCodingReferenceDemoResult,
  renderG4DemoResult,
} from '../src/evaluation/reference-artifacts.js'
import { runCodingMulticapsuleEvaluation } from '../src/evaluation/coding-multicapsule-profile.js'
import { runCodingReferenceEvaluation } from '../src/evaluation/coding-profile.js'
import { runG3ReferenceEvaluation } from '../src/evaluation/reference-profile.js'

const reportPath = resolve(process.cwd(), G3_REFERENCE_REPORT_PATH)
const summaryPath = resolve(process.cwd(), G3_REFERENCE_SUMMARY_PATH)
const codingReportPath = resolve(process.cwd(), L1_CODING_REFERENCE_REPORT_PATH)
const codingSummaryPath = resolve(process.cwd(), L1_CODING_REFERENCE_SUMMARY_PATH)
const multicapsuleReportPath = resolve(process.cwd(), L1_CODING_MULTICAPSULE_REPORT_PATH)
const multicapsuleSummaryPath = resolve(process.cwd(), L1_CODING_MULTICAPSULE_SUMMARY_PATH)
const compiled = createCompiledG3Candidate()
const evidence = await runG3ReferenceEvaluation(compiled.candidate)
const codingEvidence = await runCodingReferenceEvaluation(compiled.candidate)
const multicapsuleEvidence = await runCodingMulticapsuleEvaluation(compiled.candidate)
const committedReport = JSON.parse(await readFile(reportPath, 'utf8')) as unknown
const committedSummary = await readFile(summaryPath, 'utf8')
const committedCodingReport = JSON.parse(await readFile(codingReportPath, 'utf8')) as unknown
const committedCodingSummary = await readFile(codingSummaryPath, 'utf8')
const committedMulticapsuleReport = JSON.parse(await readFile(multicapsuleReportPath, 'utf8')) as unknown
const committedMulticapsuleSummary = await readFile(multicapsuleSummaryPath, 'utf8')

assertReferenceArtifactsMatch(committedReport, committedSummary, evidence)
assertCodingReferenceArtifactsMatch(committedCodingReport, committedCodingSummary, codingEvidence)
assertCodingMulticapsuleArtifactsMatch(
  committedMulticapsuleReport,
  committedMulticapsuleSummary,
  multicapsuleEvidence,
)
console.log([
  renderG4DemoResult(evidence),
  renderCodingReferenceDemoResult(codingEvidence),
  renderCodingMulticapsuleDemoResult(multicapsuleEvidence),
].join('\n\n'))
