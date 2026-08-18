import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createCompiledG3Candidate } from '../src/evaluation/reference-candidate.js'
import {
  formatReferenceReport,
  formatReferenceSummary,
  L1_CODING_REFERENCE_REPORT_PATH,
  L1_CODING_REFERENCE_SUMMARY_PATH,
} from '../src/evaluation/reference-artifacts.js'
import { runCodingReferenceEvaluation } from '../src/evaluation/coding-profile.js'

const outputDirectory = resolve(process.cwd(), 'fixtures', 'reports')
const compiled = createCompiledG3Candidate()
const evidence = await runCodingReferenceEvaluation(compiled.candidate)

await mkdir(outputDirectory, { recursive: true })
await writeFile(resolve(process.cwd(), L1_CODING_REFERENCE_REPORT_PATH), formatReferenceReport(evidence.report), 'utf8')
await writeFile(resolve(process.cwd(), L1_CODING_REFERENCE_SUMMARY_PATH), formatReferenceSummary(evidence), 'utf8')
