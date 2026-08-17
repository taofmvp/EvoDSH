import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createCompiledG3Candidate } from '../src/evaluation/reference-candidate.js'
import {
  assertReferenceArtifactsMatch,
  G3_REFERENCE_REPORT_PATH,
  G3_REFERENCE_SUMMARY_PATH,
  renderG4DemoResult,
} from '../src/evaluation/reference-artifacts.js'
import { runG3ReferenceEvaluation } from '../src/evaluation/reference-profile.js'

const reportPath = resolve(process.cwd(), G3_REFERENCE_REPORT_PATH)
const summaryPath = resolve(process.cwd(), G3_REFERENCE_SUMMARY_PATH)
const compiled = createCompiledG3Candidate()
const evidence = await runG3ReferenceEvaluation(compiled.candidate)
const committedReport = JSON.parse(await readFile(reportPath, 'utf8')) as unknown
const committedSummary = await readFile(summaryPath, 'utf8')

assertReferenceArtifactsMatch(committedReport, committedSummary, evidence)
console.log(renderG4DemoResult(evidence))
