import { describe, expect, it } from 'vitest'
import { parseEvaluationRunRecord } from '../src/evaluation/run-record.js'
import { PairedEvaluationRunner } from '../src/evaluation/runner.js'
import { createEvaluationFixture, referenceRunnerIdentity, successfulReferenceExecutor } from './evaluation-testkit.js'

async function referenceRun() {
  const fixture = createEvaluationFixture()
  const runs = await new PairedEvaluationRunner({ identity: referenceRunnerIdentity, cancellationGraceMs: 5 }).run({
    ...fixture,
    capsules: [fixture.capsule],
    fixtures: [fixture.workspace],
    executor: successfulReferenceExecutor,
  })
  return runs[0]!
}

describe('G3 raw run validation', () => {
  it('rejects counter-label substitution, unavailable required counters, and identity corruption', async () => {
    const run = await referenceRun()
    const relabeled = structuredClone(run) as unknown as { metrics: Array<Record<string, unknown>> }
    relabeled.metrics[0]!.name = 'primitiveDispatches'
    expect(() => parseEvaluationRunRecord(relabeled)).toThrow(/duplicate or missing|exactly once/u)

    const unavailable = structuredClone(run) as unknown as { metrics: Array<Record<string, unknown>> }
    const index = unavailable.metrics.findIndex(metric => metric.name === 'modelVisibleToolCalls')
    unavailable.metrics[index] = {
      name: 'modelVisibleToolCalls', unit: 'count', availability: 'unavailable', reason: 'hidden',
    }
    expect(() => parseEvaluationRunRecord(unavailable)).toThrow(/required counter cannot be unavailable/u)

    expect(() => parseEvaluationRunRecord({ ...run, resultDigest: run.planId })).toThrow(/does not match/u)
  })
})
