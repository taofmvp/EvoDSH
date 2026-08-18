import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { jsonDigest } from '../src/core/json.js'
import { runCodingMulticapsuleEvaluation } from '../src/evaluation/coding-multicapsule-profile.js'
import { createCompiledG3Candidate } from '../src/evaluation/reference-candidate.js'
import {
  assertCodingMulticapsuleArtifactsMatch,
  renderCodingMulticapsuleDemoResult,
} from '../src/evaluation/reference-artifacts.js'
import { parseEvaluationReport } from '../src/evaluation/report.js'

describe('G5 multi-capsule coding artifacts', () => {
  it('reconstructs the exact committed report and deterministic summary', async () => {
    const compiled = createCompiledG3Candidate()
    const evidence = await runCodingMulticapsuleEvaluation(compiled.candidate)
    const committedReport = parseEvaluationReport(JSON.parse(readFileSync(
      new URL('../fixtures/reports/l1-coding-multicapsule-report.json', import.meta.url),
      'utf8',
    )) as unknown)
    const committedSummary = readFileSync(
      new URL('../fixtures/reports/l1-coding-multicapsule-summary.txt', import.meta.url),
      'utf8',
    )
    expect(() => assertCodingMulticapsuleArtifactsMatch(committedReport, committedSummary, evidence)).not.toThrow()
    expect(committedReport).toEqual(evidence.report)
    expect(committedSummary).toBe(`${evidence.summary}\n`)
  })

  it('rejects malformed/stale evidence and renders only the scoped result', async () => {
    const compiled = createCompiledG3Candidate()
    const evidence = await runCodingMulticapsuleEvaluation(compiled.candidate)
    const semantic = JSON.parse(JSON.stringify(evidence.report)) as Record<string, unknown>
    semantic.createdAt = '2026-08-18T01:00:01Z'
    delete semantic.reportId
    const staleReport = { ...semantic, reportId: jsonDigest(semantic) }
    expect(() => assertCodingMulticapsuleArtifactsMatch({ schemaVersion: 1 }, `${evidence.summary}\n`, evidence))
      .toThrow('committed G5 multi-capsule coding report is invalid')
    expect(() => assertCodingMulticapsuleArtifactsMatch(staleReport, `${evidence.summary}\n`, evidence))
      .toThrow('committed G5 multi-capsule coding report is stale')
    expect(() => assertCodingMulticapsuleArtifactsMatch(evidence.report, `${evidence.summary} stale\n`, evidence))
      .toThrow('committed G5 multi-capsule coding summary is stale')

    const rendered = renderCodingMulticapsuleDemoResult(evidence)
    expect(rendered).toContain('capsules=3')
    expect(rendered).toContain('splits=holdout,validation')
    expect(rendered).toContain('taskSuccesses=baseline:6,candidate:6')
    expect(rendered).toContain('modelVisibleToolCalls=baseline:3,candidate:2,difference:1')
    expect(rendered).toContain('primitiveDispatches=baseline:3,candidate:3')
    expect(rendered).toContain('not real-model, statistical-generalization, or production-sandbox evidence')
  })
})
