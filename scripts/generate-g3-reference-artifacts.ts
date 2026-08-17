import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createCompiledG3Candidate } from '../src/evaluation/reference-candidate.js'
import {
  formatReferenceReport,
  formatReferenceSummary,
  G3_REFERENCE_REPORT_PATH,
  G3_REFERENCE_SUMMARY_PATH,
} from '../src/evaluation/reference-artifacts.js'
import { runG3ReferenceEvaluation } from '../src/evaluation/reference-profile.js'

const outputDirectory = resolve(process.cwd(), 'fixtures', 'reports')
const compiled = await createCompiledG3Candidate()
const evidence = await runG3ReferenceEvaluation(compiled.candidate)

await mkdir(outputDirectory, { recursive: true })
await writeFile(resolve(process.cwd(), G3_REFERENCE_REPORT_PATH), formatReferenceReport(evidence.report), 'utf8')
await writeFile(resolve(process.cwd(), G3_REFERENCE_SUMMARY_PATH), formatReferenceSummary(evidence), 'utf8')
