import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { jsonDigest } from '../src/core/json.js'
import { createCompiledG3Candidate } from '../src/evaluation/reference-candidate.js'
import {
  assertCodingReferenceArtifactsMatch,
  renderCodingReferenceDemoResult,
} from '../src/evaluation/reference-artifacts.js'
import { runCodingReferenceEvaluation } from '../src/evaluation/coding-profile.js'
import { parseEvaluationReport } from '../src/evaluation/report.js'

describe('L1 coding reference artifacts', () => {
  it('reconstructs the exact committed report and deterministic summary', async () => {
    const compiled = createCompiledG3Candidate()
    const evidence = await runCodingReferenceEvaluation(compiled.candidate)
    const committedReport = parseEvaluationReport(JSON.parse(readFileSync(
      new URL('../fixtures/reports/l1-coding-reference-report.json', import.meta.url),
      'utf8',
    )) as unknown)
    const committedSummary = readFileSync(
      new URL('../fixtures/reports/l1-coding-reference-summary.txt', import.meta.url),
      'utf8',
    )
    expect(() => assertCodingReferenceArtifactsMatch(committedReport, committedSummary, evidence)).not.toThrow()
    expect(committedReport).toEqual(evidence.report)
    expect(committedSummary).toBe(`${evidence.summary}\n`)
  })

  it('rejects stale coding evidence and renders only the scoped measured claim', async () => {
    const compiled = createCompiledG3Candidate()
    const evidence = await runCodingReferenceEvaluation(compiled.candidate)
    const semantic = JSON.parse(JSON.stringify(evidence.report)) as Record<string, unknown>
    semantic.createdAt = '2026-08-18T00:00:01Z'
    delete semantic.reportId
    const staleReport = { ...semantic, reportId: jsonDigest(semantic) }
    expect(() => assertCodingReferenceArtifactsMatch({ schemaVersion: 1 }, `${evidence.summary}\n`, evidence))
      .toThrow('committed L1 coding report is invalid')
    expect(() => assertCodingReferenceArtifactsMatch(staleReport, `${evidence.summary}\n`, evidence))
      .toThrow('committed L1 coding report is stale')
    expect(() => assertCodingReferenceArtifactsMatch(evidence.report, `${evidence.summary} stale\n`, evidence))
      .toThrow('committed L1 coding summary is stale')

    const rendered = renderCodingReferenceDemoResult(evidence)
    expect(rendered).toContain('taskSuccesses=baseline:2,candidate:2')
    expect(rendered).toContain('modelVisibleToolCalls=baseline:3,candidate:2,difference:1')
    expect(rendered).toContain('primitiveDispatches=baseline:3,candidate:3')
    expect(rendered).toContain('not real-model, generalization, or production-sandbox evidence')
  })
})
