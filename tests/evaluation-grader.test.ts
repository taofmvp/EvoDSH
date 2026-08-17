import { describe, expect, it } from 'vitest'
import { jsonDigest } from '../src/core/json.js'
import { createTaskCapsule } from '../src/evaluation/artifacts.js'
import { GraderRegistry, createGraderPolicyDigest } from '../src/evaluation/grader.js'

const digest = (label: string): string => jsonDigest({ label })

function capsule(policyDigest: string) {
  return createTaskCapsule({
    name: 'capsule', split: 'validation', workspaceFixtureId: digest('workspace'), task: { prompt: 'Count.' },
    execution: {
      runnerIdentity: 'runner-v1', environmentPolicyId: 'memory-v1', networkPolicy: 'deny',
      dshIdentity: 'dsh-v1', adapterIdentity: 'adapter-v1', compilerIdentity: 'compiler-v1',
      catalogId: digest('catalog'), primitiveSetDigest: digest('primitives'),
      dependencyLockDigest: digest('dependency-lock'), sourceReferenceIdentity: 'deepseek-harness-source-reference:test',
    },
    model: { providerIdentity: 'fixture-v1', modelIdentity: 'actor-v1', configDigest: digest('model') },
    budgets: {
      timeoutMs: 1000, maxModelVisibleToolCalls: 4, maxCompositeInvocations: 1,
      maxPrimitiveDispatches: 4, maxFailedPrimitiveDispatches: 0,
    },
    graders: [{ policyId: 'line-count-v1', policyDigest, role: 'task-success' }],
  })
}

describe('protected deterministic grader registry', () => {
  it('resolves exact policy identity and returns only immutable evidence digests', async () => {
    const policyDigest = createGraderPolicyDigest('line-count-v1', 'line-count-policy-v1', { expected: 3 })
    const registry = new GraderRegistry([{
      id: 'line-count-v1', digest: policyDigest,
      grade: ({ result }) => ({ passed: jsonDigest(result) === jsonDigest({ lineCount: 3 }), evidence: { checked: 'lineCount' } }),
    }])
    const task = capsule(policyDigest)
    registry.assertCapsule(task)
    const outcome = await registry.grade(task.graders[0]!, {
      capsule: task,
      result: { lineCount: 3 },
      workspace: { read: () => '', list: () => [] },
    })
    expect(outcome).toEqual({
      policyId: 'line-count-v1',
      passed: true,
      evidenceDigest: jsonDigest({ checked: 'lineCount' }),
    })
  })

  it('rejects missing and drifted grader policies before execution', () => {
    const policyDigest = createGraderPolicyDigest('line-count-v1', 'line-count-policy-v1', { expected: 3 })
    const registry = new GraderRegistry([{
      id: 'line-count-v1', digest: policyDigest,
      grade: () => ({ passed: true, evidence: null }),
    }])
    expect(() => registry.assertCapsule(capsule(digest('drifted')))).toThrow(/digest drifted/u)
    expect(() => new GraderRegistry([])).toThrow(/must not be empty/u)
  })
})
