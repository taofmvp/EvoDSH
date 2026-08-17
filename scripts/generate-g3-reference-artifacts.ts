import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { runG3ReferenceEvaluation } from '../src/evaluation/reference-profile.js'
import { createCompiledG3Candidate } from '../tests/g3-candidate-testkit.js'

const outputDirectory = resolve(process.cwd(), 'fixtures', 'reports')
const compiled = await createCompiledG3Candidate()
const evidence = await runG3ReferenceEvaluation(compiled.candidate)

await mkdir(outputDirectory, { recursive: true })
await writeFile(resolve(outputDirectory, 'g3-reference-report.json'), `${JSON.stringify(evidence.report, null, 2)}\n`, 'utf8')
await writeFile(resolve(outputDirectory, 'g3-reference-summary.txt'), `${evidence.summary}\n`, 'utf8')
