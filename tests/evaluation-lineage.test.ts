import { describe, expect, it } from 'vitest'
import { assertCompiledCandidate } from '../src/composite/compiler.js'
import {
  createCandidateArtifactDescriptor,
  parseCandidateArtifactDescriptor,
} from '../src/evaluation/artifacts.js'
import {
  BaselineLineageStore,
  parseBaselineLineageRecord,
  parseBaselineTransitionRecord,
} from '../src/evaluation/lineage.js'
import {
  createEvaluationReport,
  parseEvaluationReport,
} from '../src/evaluation/report.js'
import { PairedEvaluationRunner, type EvaluationArmExecutor } from '../src/evaluation/runner.js'
import { createCompiledG3Candidate } from '../src/evaluation/reference-candidate.js'
import { createEvaluationFixture, referenceRunnerIdentity, successfulReferenceExecutor } from './evaluation-testkit.js'

async function evaluationEvidence(executor: EvaluationArmExecutor = successfulReferenceExecutor) {
  const compiled = await createCompiledG3Candidate()
  const fixture = createEvaluationFixture({ candidate: compiled.descriptor })
  const runner = new PairedEvaluationRunner({ identity: referenceRunnerIdentity, cancellationGraceMs: 5 })
  const runs = await runner.run({
    ...fixture,
    capsules: [fixture.capsule],
    fixtures: [fixture.workspace],
    executor,
  })
  const report = createEvaluationReport({
    createdAt: '2026-08-17T13:00:00Z',
    plan: fixture.plan,
    suite: fixture.suite,
    capsules: [fixture.capsule],
    baseline: fixture.baseline,
    candidate: compiled.descriptor,
    runs,
  })
  return { compiled, fixture, report, runs }
}

describe('G3 manual promotion and append-only lineage', () => {
  it('promotes only the exact eligible artifact and restores the stored parent without regeneration', async () => {
    const { compiled, fixture, report } = await evaluationEvidence()
    expect(report.decision.status).toBe('eligible')
    const store = new BaselineLineageStore({
      initialBaseline: fixture.baseline,
      createdAt: '2026-08-17T13:01:00Z',
      actor: 'maintainer-a',
    })
    const storedParent = store.activeBaseline
    store.addReport(report, compiled.descriptor)
    const promoted = store.promote({
      reportId: report.reportId,
      candidate: compiled.descriptor,
      createdAt: '2026-08-17T13:02:00Z',
      actor: 'maintainer-a',
    })

    expect(store.activeBaseline).toBe(promoted)
    expect(promoted.artifactIds).toContain(compiled.descriptor.artifactDigest)
    expect(promoted.baselineId).not.toBe(storedParent.baselineId)
    expect(store.records).toHaveLength(2)
    expect(store.records[1]).toMatchObject({
      parentBaselineId: storedParent.baselineId,
      sourceCandidateId: compiled.descriptor.candidateId,
      evaluationReportId: report.reportId,
    })
    expect(parseBaselineLineageRecord(store.records[1])).toEqual(store.records[1])
    expect(parseBaselineTransitionRecord(store.transitions[0])).toEqual(store.transitions[0])

    const restored = store.rollback({ createdAt: '2026-08-17T13:03:00Z', actor: 'maintainer-b' })
    expect(restored).toBe(storedParent)
    expect(store.activeBaseline).toBe(storedParent)
    expect(store.records).toHaveLength(2)
    expect(store.transitions.map(item => item.kind)).toEqual(['promotion', 'rollback'])
    expect(store.transitions[1]).toMatchObject({
      fromBaselineId: promoted.baselineId,
      toBaselineId: storedParent.baselineId,
      candidateId: null,
      evaluationReportId: null,
    })
  })

  it('rejects parsed/forged evidence, rejected or inconclusive reports, stale baselines, and parentless rollback atomically', async () => {
    const { compiled, fixture, report, runs } = await evaluationEvidence()
    const newStore = () => new BaselineLineageStore({
      initialBaseline: fixture.baseline,
      createdAt: '2026-08-17T14:00:00Z',
      actor: 'maintainer-a',
    })

    const unownedReport = parseEvaluationReport(report)
    expect(() => newStore().addReport(unownedReport, compiled.descriptor)).toThrow(/evaluator-owned/u)
    const untrustedDescriptor = parseCandidateArtifactDescriptor(compiled.descriptor)
    expect(() => newStore().addReport(report, untrustedDescriptor)).toThrow(/compiler-owned/u)
    expect(() => createCandidateArtifactDescriptor({} as never)).toThrow(/compiler-owned/u)
    expect(() => assertCompiledCandidate({} as never)).toThrow(/compiler-owned/u)

    const rejectedExecutor: EvaluationArmExecutor = {
      execute(context) {
        if (context.arm === 'baseline') return successfulReferenceExecutor.execute(context)
        context.metrics.recordModelVisibleToolCall({ composite: true })
        return { outcome: 'failure', result: null, safetyViolations: [], failureReason: 'candidate failed' }
      },
    }
    const rejectedEvidence = await evaluationEvidence(rejectedExecutor)
    expect(rejectedEvidence.report.decision.status).toBe('rejected')
    const rejectedStore = new BaselineLineageStore({
      initialBaseline: rejectedEvidence.fixture.baseline,
      createdAt: '2026-08-17T14:01:00Z',
      actor: 'maintainer-a',
    })
    rejectedStore.addReport(rejectedEvidence.report, rejectedEvidence.compiled.descriptor)
    const rejectedBefore = rejectedStore.activeBaseline
    expect(() => rejectedStore.promote({
      reportId: rejectedEvidence.report.reportId,
      candidate: rejectedEvidence.compiled.descriptor,
      createdAt: '2026-08-17T14:02:00Z',
      actor: 'maintainer-a',
    })).toThrow(/eligible/u)
    expect(rejectedStore.activeBaseline).toBe(rejectedBefore)

    const inconclusive = createEvaluationReport({
      createdAt: '2026-08-17T14:03:00Z',
      plan: fixture.plan,
      suite: fixture.suite,
      capsules: [fixture.capsule],
      baseline: fixture.baseline,
      candidate: compiled.descriptor,
      runs: runs.slice(0, -1),
    })
    const inconclusiveStore = newStore()
    inconclusiveStore.addReport(inconclusive, compiled.descriptor)
    expect(() => inconclusiveStore.promote({
      reportId: inconclusive.reportId,
      candidate: compiled.descriptor,
      createdAt: '2026-08-17T14:04:00Z',
      actor: 'maintainer-a',
    })).toThrow(/valid report/u)

    const staleStore = newStore()
    staleStore.addReport(report, compiled.descriptor)
    staleStore.promote({
      reportId: report.reportId,
      candidate: compiled.descriptor,
      createdAt: '2026-08-17T14:05:00Z',
      actor: 'maintainer-a',
    })
    const promoted = staleStore.activeBaseline
    expect(() => staleStore.promote({
      reportId: report.reportId,
      candidate: compiled.descriptor,
      createdAt: '2026-08-17T14:06:00Z',
      actor: 'maintainer-a',
    })).toThrow(/active baseline/u)
    expect(staleStore.activeBaseline).toBe(promoted)

    const rootOnly = newStore()
    expect(() => rootOnly.rollback({ createdAt: '2026-08-17T14:07:00Z', actor: 'maintainer-a' })).toThrow(/no rollback parent/u)
    expect(rootOnly.transitions).toHaveLength(0)
  })

  it('rejects lineage and transition identity tampering', async () => {
    const { compiled, fixture, report } = await evaluationEvidence()
    const store = new BaselineLineageStore({
      initialBaseline: fixture.baseline,
      createdAt: '2026-08-17T15:00:00Z',
      actor: 'maintainer-a',
    })
    store.addReport(report, compiled.descriptor)
    store.promote({
      reportId: report.reportId,
      candidate: compiled.descriptor,
      createdAt: '2026-08-17T15:01:00Z',
      actor: 'maintainer-a',
    })
    expect(() => parseBaselineLineageRecord({ ...store.records[1], actor: 'tampered' })).toThrow(/does not match/u)
    expect(() => parseBaselineTransitionRecord({ ...store.transitions[0], toBaselineId: fixture.baseline.baselineId })).toThrow()
  })
})
