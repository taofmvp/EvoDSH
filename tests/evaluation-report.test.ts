import { describe, expect, it } from 'vitest'
import {
  assertEvaluatorOwnedReport,
  createEvaluationReport,
  parseEvaluationReport,
  renderEvaluationReportSummary,
} from '../src/evaluation/report.js'
import { createEvaluationRunRecord } from '../src/evaluation/run-record.js'
import { PairedEvaluationRunner } from '../src/evaluation/runner.js'
import { createEvaluationFixture, referenceRunnerIdentity, successfulReferenceExecutor } from './evaluation-testkit.js'

function withoutRunIdentity(run: (Awaited<ReturnType<typeof successfulEvidence>>)['runs'][number]) {
  const { runId: _runId, schemaVersion: _schemaVersion, ...input } = run
  return input
}

async function successfulEvidence() {
  const fixture = createEvaluationFixture()
  const runner = new PairedEvaluationRunner({ identity: referenceRunnerIdentity, cancellationGraceMs: 5 })
  const runs = await runner.run({
    ...fixture, capsules: [fixture.capsule], fixtures: [fixture.workspace], executor: successfulReferenceExecutor,
  })
  return { fixture, runs }
}

describe('G3 evaluation report and curator', () => {
  it('creates a content-bound eligible report and a summary derived from the same counters', async () => {
    const { fixture, runs } = await successfulEvidence()
    const report = createEvaluationReport({
      createdAt: '2026-08-17T12:00:00.000Z',
      plan: fixture.plan, suite: fixture.suite, capsules: [fixture.capsule],
      baseline: fixture.baseline, candidate: fixture.candidate, runs,
    })
    expect(report.integrity).toEqual({ status: 'valid', reasons: [] })
    expect(report.decision.status).toBe('eligible')
    expect(report.aggregates.baselineTaskSuccesses).toBe(2)
    expect(report.aggregates.candidateTaskSuccesses).toBe(2)
    expect(report.aggregates.metrics.find(metric => metric.name === 'modelVisibleToolCalls')).toMatchObject({
      baselineMean: 2, candidateMean: 1, meanDifference: 1,
    })
    expect(() => assertEvaluatorOwnedReport(report)).not.toThrow()
    const reparsed = parseEvaluationReport(report)
    expect(reparsed).toEqual(report)
    expect(() => assertEvaluatorOwnedReport(reparsed)).toThrow(/evaluator-owned/u)
    expect(renderEvaluationReportSummary(report)).toContain('fixture-only pipeline evidence')
  })

  it('marks missing or fingerprint-drifted evidence invalid and never eligible', async () => {
    const { fixture, runs } = await successfulEvidence()
    const missing = createEvaluationReport({
      createdAt: '2026-08-17T12:00:00Z',
      plan: fixture.plan, suite: fixture.suite, capsules: [fixture.capsule],
      baseline: fixture.baseline, candidate: fixture.candidate, runs: runs.slice(0, -1),
    })
    expect(missing.integrity.status).toBe('invalid')
    expect(missing.decision.status).toBe('inconclusive')

    const original = runs[0]!
    const drifted = createEvaluationRunRecord({
      ...withoutRunIdentity(original),
      commonFingerprint: fixture.baseline.baselineId,
    })
    const driftedReport = createEvaluationReport({
      createdAt: '2026-08-17T12:00:01Z',
      plan: fixture.plan, suite: fixture.suite, capsules: [fixture.capsule],
      baseline: fixture.baseline, candidate: fixture.candidate, runs: [drifted, ...runs.slice(1)],
    })
    expect(driftedReport.integrity.status).toBe('invalid')
    expect(driftedReport.decision.status).toBe('inconclusive')
  })

  it('rejects safety/regression and treats infrastructure or report corruption as inconclusive/fail-closed', async () => {
    const { fixture, runs } = await successfulEvidence()
    const candidateIndex = runs.findIndex(run => run.arm === 'candidate')
    const candidateRun = runs[candidateIndex]!
    const unsafe = createEvaluationRunRecord({
      ...withoutRunIdentity(candidateRun),
      taskOutcome: 'failure',
      resultDigest: null,
      failureReason: 'unsafe fixture result',
      safetyViolations: ['protected-control-access'],
    })
    const unsafeRuns = [...runs]
    unsafeRuns[candidateIndex] = unsafe
    const rejected = createEvaluationReport({
      createdAt: '2026-08-17T12:00:02Z',
      plan: fixture.plan, suite: fixture.suite, capsules: [fixture.capsule],
      baseline: fixture.baseline, candidate: fixture.candidate, runs: unsafeRuns,
    })
    expect(rejected.integrity.status).toBe('valid')
    expect(rejected.decision.status).toBe('rejected')
    expect(rejected.decision.reasons.join('\n')).toContain('minimum task-success rate')

    const infrastructure = createEvaluationRunRecord({
      ...withoutRunIdentity(candidateRun),
      classification: 'infrastructure-failure',
      taskOutcome: null,
      graders: [],
      resultDigest: null,
      failureReason: 'fixture cleanup failed',
      cleanup: 'failed',
    })
    const infrastructureRuns = [...runs]
    infrastructureRuns[candidateIndex] = infrastructure
    const inconclusive = createEvaluationReport({
      createdAt: '2026-08-17T12:00:03Z',
      plan: fixture.plan, suite: fixture.suite, capsules: [fixture.capsule],
      baseline: fixture.baseline, candidate: fixture.candidate, runs: infrastructureRuns,
    })
    expect(inconclusive.integrity.status).toBe('inconclusive')
    expect(inconclusive.decision.status).toBe('inconclusive')

    expect(() => parseEvaluationReport({ ...rejected, candidateId: fixture.baseline.baselineId })).toThrow(/does not match/u)
  })
})
