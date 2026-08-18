import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { runCodingMulticapsuleEvaluation } from '../src/evaluation/coding-multicapsule-profile.js'
import { createCompiledG3Candidate } from '../src/evaluation/reference-candidate.js'
import {
  formatReferenceReport,
  formatReferenceSummary,
  L1_CODING_MULTICAPSULE_REPORT_PATH,
  L1_CODING_MULTICAPSULE_SUMMARY_PATH,
} from '../src/evaluation/reference-artifacts.js'

const outputDirectory = resolve(process.cwd(), 'fixtures', 'reports')
const compiled = createCompiledG3Candidate()
const evidence = await runCodingMulticapsuleEvaluation(compiled.candidate)

await mkdir(outputDirectory, { recursive: true })
await writeFile(resolve(process.cwd(), L1_CODING_MULTICAPSULE_REPORT_PATH), formatReferenceReport(evidence.report), 'utf8')
await writeFile(resolve(process.cwd(), L1_CODING_MULTICAPSULE_SUMMARY_PATH), formatReferenceSummary(evidence), 'utf8')
