import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createCompiledG3Candidate } from '../src/evaluation/reference-candidate.js'
import { DSH_DEPENDENCY_LOCK_DIGEST, DSH_SOURCE_REFERENCE_IDENTITY } from '../src/dsh/identity.js'
import { jsonDigest } from '../src/core/json.js'
import { assertCandidateDescriptorMatches } from '../src/evaluation/artifacts.js'
import { BaselineLineageStore } from '../src/evaluation/lineage.js'
import { metricValue } from '../src/evaluation/run-record.js'
import { parseEvaluationReport } from '../src/evaluation/report.js'
import { assertReferenceArtifactsMatch, renderG4DemoResult } from '../src/evaluation/reference-artifacts.js'
import {
  createG3ReferenceEvaluationProfile,
  runG3ReferenceEvaluation,
} from '../src/evaluation/reference-profile.js'

describe('G3 DSH-backed reference evaluation', () => {
  it('reconstructs candidate evidence, evaluates through rc.6 ToolRuntime, and rolls back exactly', async () => {
    const compiled = await createCompiledG3Candidate()
    const profile = createG3ReferenceEvaluationProfile(compiled.candidate)
    expect(() => assertCandidateDescriptorMatches(profile.candidate, compiled.candidate)).not.toThrow()

    const evidence = await runG3ReferenceEvaluation(compiled.candidate)
    const { report } = evidence
    expect(report.integrity).toEqual({ status: 'valid', reasons: [] })
    expect(report.decision.status).toBe('eligible')
    expect(report.runs).toHaveLength(4)
    expect(report.comparisonManifest).toMatchObject({
      repetitions: 2,
      orderPolicy: 'alternating-v1',
      dshIdentities: ['dsh-package-family:0.1.0-rc.6'],
      compilerIdentities: ['l1-composite-compiler-v1'],
      modelIdentities: ['deterministic-fixture-actor-v1'],
      networkPolicies: ['deny'],
      dependencyLockDigests: [DSH_DEPENDENCY_LOCK_DIGEST],
      sourceReferenceIdentities: [DSH_SOURCE_REFERENCE_IDENTITY],
    })
    const lockBytes = readFileSync(new URL('../pnpm-lock.yaml', import.meta.url))
    expect(`sha256:${createHash('sha256').update(lockBytes).digest('hex')}`).toBe(DSH_DEPENDENCY_LOCK_DIGEST)
    expect(report.runs.map(run => `${run.repetition}:${run.arm}`)).toEqual([
      '0:baseline', '0:candidate', '1:candidate', '1:baseline',
    ])
    for (const run of report.runs) {
      expect(run.taskOutcome).toBe('success')
      expect(metricValue(run, 'primitiveDispatches')).toBe(2)
      expect(metricValue(run, 'failedPrimitiveDispatches')).toBe(0)
      expect(metricValue(run, 'modelVisibleToolCalls')).toBe(run.arm === 'baseline' ? 2 : 1)
      expect(metricValue(run, 'compositeInvocations')).toBe(run.arm === 'candidate' ? 1 : 0)
    }
    expect(evidence.summary).toContain(`Evaluation report ${report.reportId}`)
    expect(evidence.summary).toContain('fixture-only pipeline evidence')
    const committedReport = parseEvaluationReport(JSON.parse(readFileSync(
      new URL('../fixtures/reports/g3-reference-report.json', import.meta.url),
      'utf8',
    )) as unknown)
    const committedSummary = readFileSync(
      new URL('../fixtures/reports/g3-reference-summary.txt', import.meta.url),
      'utf8',
    )
    expect(committedReport).toEqual(report)
    expect(committedSummary).toBe(`${evidence.summary}\n`)

    const store = new BaselineLineageStore({
      initialBaseline: profile.baseline,
      createdAt: '2026-08-17T16:01:00Z',
      actor: 'g3-reference-maintainer',
    })
    const parent = store.activeBaseline
    store.addReport(report, profile.candidate)
    const promoted = store.promote({
      reportId: report.reportId,
      candidate: profile.candidate,
      createdAt: '2026-08-17T16:02:00Z',
      actor: 'g3-reference-maintainer',
    })
    expect(promoted.artifactIds).toEqual([compiled.candidate.artifactDigest])
    expect(store.rollback({
      createdAt: '2026-08-17T16:03:00Z',
      actor: 'g3-reference-maintainer',
    })).toBe(parent)
  })

  it('rejects stale committed report and summary artifacts', async () => {
    const compiled = await createCompiledG3Candidate()
    const evidence = await runG3ReferenceEvaluation(compiled.candidate)
    const report = JSON.parse(JSON.stringify(evidence.report)) as Record<string, unknown>
    report.createdAt = '2026-08-18T00:00:00Z'
    delete report.reportId
    const staleReport = { ...report, reportId: jsonDigest(report) }
    expect(() => assertReferenceArtifactsMatch(staleReport, `${evidence.summary}\n`, evidence))
      .toThrow('committed G3 report is stale')
    expect(() => assertReferenceArtifactsMatch(evidence.report, `${evidence.summary} stale\n`, evidence))
      .toThrow('committed G3 summary is stale')
    expect(renderG4DemoResult(evidence)).toContain('artifacts=current')
    expect(renderG4DemoResult(evidence)).toContain('not real-model or production-performance evidence')
  })
})
