import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createCompiledG3Candidate } from '../src/evaluation/reference-candidate.js'
import {
  assertCodingReferenceArtifactsMatch,
  assertReferenceArtifactsMatch,
  G3_REFERENCE_REPORT_PATH,
  G3_REFERENCE_SUMMARY_PATH,
  L1_CODING_REFERENCE_REPORT_PATH,
  L1_CODING_REFERENCE_SUMMARY_PATH,
  renderCodingReferenceDemoResult,
  renderG4DemoResult,
} from '../src/evaluation/reference-artifacts.js'
import { runCodingReferenceEvaluation } from '../src/evaluation/coding-profile.js'
import { runG3ReferenceEvaluation } from '../src/evaluation/reference-profile.js'

const reportPath = resolve(process.cwd(), G3_REFERENCE_REPORT_PATH)
const summaryPath = resolve(process.cwd(), G3_REFERENCE_SUMMARY_PATH)
const codingReportPath = resolve(process.cwd(), L1_CODING_REFERENCE_REPORT_PATH)
const codingSummaryPath = resolve(process.cwd(), L1_CODING_REFERENCE_SUMMARY_PATH)
const compiled = createCompiledG3Candidate()
const evidence = await runG3ReferenceEvaluation(compiled.candidate)
const codingEvidence = await runCodingReferenceEvaluation(compiled.candidate)
const committedReport = JSON.parse(await readFile(reportPath, 'utf8')) as unknown
const committedSummary = await readFile(summaryPath, 'utf8')
const committedCodingReport = JSON.parse(await readFile(codingReportPath, 'utf8')) as unknown
const committedCodingSummary = await readFile(codingSummaryPath, 'utf8')

assertReferenceArtifactsMatch(committedReport, committedSummary, evidence)
assertCodingReferenceArtifactsMatch(committedCodingReport, committedCodingSummary, codingEvidence)
console.log(`${renderG4DemoResult(evidence)}\n\n${renderCodingReferenceDemoResult(codingEvidence)}`)
