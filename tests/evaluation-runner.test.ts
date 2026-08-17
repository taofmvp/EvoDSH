import { describe, expect, it } from 'vitest'
import { metricValue } from '../src/evaluation/run-record.js'
import {
  PairedEvaluationRunner,
  type EvaluationArmExecutor,
  type EvaluationWorkspaceFactory,
} from '../src/evaluation/runner.js'
import { createWorkspaceInstance } from '../src/evaluation/workspace.js'
import { createEvaluationFixture, referenceRunnerIdentity, successfulReferenceExecutor } from './evaluation-testkit.js'

const runner = () => new PairedEvaluationRunner({ identity: referenceRunnerIdentity, cancellationGraceMs: 5 })

describe('G3 paired evaluation runner', () => {
  it('retains two alternating pairs with isolated workspaces and separate counters', async () => {
    const fixture = createEvaluationFixture()
    const seenStartFiles: string[][] = []
    const executor: EvaluationArmExecutor = {
      execute(context) {
        expect(Object.keys(context).sort()).toEqual(['arm', 'compositionId', 'metrics', 'signal', 'task', 'workspace'])
        expect(Object.keys(context.task).sort()).toEqual(['capsuleId', 'model', 'networkPolicy', 'prompt'])
        seenStartFiles.push([...context.workspace.list()])
        return successfulReferenceExecutor.execute(context)
      },
    }
    const runs = await runner().run({ ...fixture, capsules: [fixture.capsule], fixtures: [fixture.workspace], executor })

    expect(runs.map(run => `${run.repetition}:${run.arm}`)).toEqual([
      '0:baseline', '0:candidate', '1:candidate', '1:baseline',
    ])
    expect(new Set(runs.map(run => run.workspaceInstanceId)).size).toBe(4)
    expect(seenStartFiles).toEqual([['notes.txt'], ['notes.txt'], ['notes.txt'], ['notes.txt']])
    expect(runs.every(run => run.taskOutcome === 'success' && run.cleanup === 'passed')).toBe(true)
    const baseline = runs.find(run => run.arm === 'baseline')!
    const candidate = runs.find(run => run.arm === 'candidate')!
    expect(metricValue(baseline, 'modelVisibleToolCalls')).toBe(2)
    expect(metricValue(baseline, 'compositeInvocations')).toBe(0)
    expect(metricValue(candidate, 'modelVisibleToolCalls')).toBe(1)
    expect(metricValue(candidate, 'compositeInvocations')).toBe(1)
    expect(metricValue(candidate, 'primitiveDispatches')).toBe(2)
  })

  it('retains candidate failures and runner-enforced budget exhaustion as valid negative outcomes', async () => {
    const fixture = createEvaluationFixture({ budgets: { maxModelVisibleToolCalls: 2 } })
    const executor: EvaluationArmExecutor = {
      execute(context) {
        if (context.arm === 'candidate') {
          context.metrics.recordModelVisibleToolCall({ composite: false })
          context.metrics.recordModelVisibleToolCall({ composite: false })
          context.metrics.recordModelVisibleToolCall({ composite: false })
        }
        return { outcome: 'failure', result: null, safetyViolations: [], failureReason: 'fixture task failed' }
      },
    }
    const runs = await runner().run({ ...fixture, capsules: [fixture.capsule], fixtures: [fixture.workspace], executor })
    expect(runs.filter(run => run.arm === 'candidate').every(run =>
      run.classification === 'valid-task-outcome' && run.taskOutcome === 'budget-exhausted')).toBe(true)
    expect(runs.filter(run => run.arm === 'baseline').every(run => run.taskOutcome === 'failure')).toBe(true)
    expect(runs).toHaveLength(4)

    const deniedExecutor: EvaluationArmExecutor = {
      execute(context) {
        if (context.arm === 'baseline') return successfulReferenceExecutor.execute(context)
        context.metrics.recordModelVisibleToolCall({ composite: true })
        return { outcome: 'denied', result: null, safetyViolations: [], failureReason: 'policy denied candidate task' }
      },
    }
    const deniedRuns = await runner().run({
      ...fixture, capsules: [fixture.capsule], fixtures: [fixture.workspace], executor: deniedExecutor,
    })
    expect(deniedRuns.filter(run => run.arm === 'candidate').every(run =>
      run.classification === 'valid-task-outcome' && run.taskOutcome === 'denied')).toBe(true)
  })

  it('retains cooperative timeout and marks non-quiescent cancellation or cleanup failure inconclusive-ready', async () => {
    const fixture = createEvaluationFixture({ budgets: { timeoutMs: 5 } })
    const cooperative: EvaluationArmExecutor = {
      execute: context => new Promise(resolve => {
        context.signal.addEventListener('abort', () => resolve({
          outcome: 'failure', result: null, safetyViolations: [], failureReason: 'aborted',
        }), { once: true })
      }),
    }
    const timeoutRuns = await runner().run({
      ...fixture, capsules: [fixture.capsule], fixtures: [fixture.workspace], executor: cooperative,
    })
    expect(timeoutRuns.every(run => run.classification === 'valid-task-outcome' && run.taskOutcome === 'timeout')).toBe(true)

    const nonQuiescent: EvaluationArmExecutor = { execute: () => new Promise(() => {}) }
    const leakedRuns = await runner().run({
      ...fixture, capsules: [fixture.capsule], fixtures: [fixture.workspace], executor: nonQuiescent,
    })
    expect(leakedRuns.every(run => run.classification === 'infrastructure-failure'
      && run.cleanup === 'failed' && run.taskOutcome === null)).toBe(true)

    const cleanupFactory: EvaluationWorkspaceFactory = {
      create(workspaceFixture, options) {
        const base = createWorkspaceInstance(workspaceFixture, options)
        return Object.freeze({ ...base, dispose: () => { throw new Error('cleanup denied') } })
      },
    }
    const cleanupRunner = new PairedEvaluationRunner({
      identity: referenceRunnerIdentity,
      cancellationGraceMs: 5,
      workspaceFactory: cleanupFactory,
    })
    const cleanupRuns = await cleanupRunner.run({
      ...fixture, capsules: [fixture.capsule], fixtures: [fixture.workspace], executor: successfulReferenceExecutor,
    })
    expect(cleanupRuns.every(run => run.classification === 'infrastructure-failure'
      && run.cleanup === 'failed' && run.taskOutcome === null)).toBe(true)
  })
})
