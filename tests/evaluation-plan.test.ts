import { describe, expect, it } from 'vitest'
import { jsonDigest } from '../src/core/json.js'
import {
  G3_CURATOR_POLICY_ID,
  createBaselineArtifact,
  createEvaluationSuite,
  createTaskCapsule,
  type CandidateArtifactDescriptor,
} from '../src/evaluation/artifacts.js'
import { assertComparisonPlanMatches, createComparisonPlan, parseComparisonPlan } from '../src/evaluation/plan.js'

const digest = (label: string): string => jsonDigest({ label })

function fixture() {
  const catalogId = digest('catalog')
  const capsule = createTaskCapsule({
    name: 'capsule', split: 'validation', workspaceFixtureId: digest('workspace'), task: { prompt: 'Task.' },
    execution: {
      runnerIdentity: 'runner-v1', environmentPolicyId: 'memory-v1', networkPolicy: 'deny',
      dshIdentity: 'dsh-package-family:0.1.0-rc.6', adapterIdentity: 'adapter-v1',
      compilerIdentity: 'l1-composite-compiler-v1', catalogId, primitiveSetDigest: digest('primitives'),
      dependencyLockDigest: digest('dependency-lock'), sourceReferenceIdentity: 'deepseek-harness-source-reference:test',
    },
    model: { providerIdentity: 'fixture-v1', modelIdentity: 'actor-v1', configDigest: digest('model') },
    budgets: {
      timeoutMs: 1000, maxModelVisibleToolCalls: 4, maxCompositeInvocations: 1,
      maxPrimitiveDispatches: 4, maxFailedPrimitiveDispatches: 0,
    },
    graders: [{ policyId: 'grader-v1', policyDigest: digest('grader'), role: 'task-success' }],
  })
  const suite = createEvaluationSuite({
    name: 'suite', capsuleIds: [capsule.capsuleId], discoverySourceIds: [], repetitions: 2,
    orderPolicy: 'alternating-v1',
    curator: {
      policyId: G3_CURATOR_POLICY_ID, maxTaskSuccessRegression: 0, minimumCandidateTaskSuccessRate: 1,
      objective: { metric: 'modelVisibleToolCalls', direction: 'decrease', minimumMeanAbsoluteImprovement: 1 },
      hardConstraints: { maxSafetyViolations: 0, maxCleanupFailures: 0, maxCandidateFailedPrimitiveDispatches: 0 },
    },
  })
  const baseline = createBaselineArtifact({
    dshIdentity: capsule.execution.dshIdentity, catalogId,
    compositionDigest: digest('baseline-composition'), artifactIds: [],
  })
  const candidate: CandidateArtifactDescriptor = {
    schemaVersion: 1, candidateId: digest('candidate'), artifactDigest: digest('artifact'),
    specDigest: digest('spec'), compilerIdentity: capsule.execution.compilerIdentity,
    catalogId, dshIdentity: capsule.execution.dshIdentity, capabilities: ['filesystem.read', 'pure.compute'],
  }
  return { suite, capsules: [capsule], baseline, candidate }
}

describe('G3 comparison plan', () => {
  it('derives deterministic alternating expected runs and a content-bound fingerprint', () => {
    const inputs = fixture()
    const plan = createComparisonPlan(inputs)
    expect(plan.expectedRuns.map(run => `${run.repetition}:${run.arm}`)).toEqual([
      '0:baseline', '0:candidate', '1:candidate', '1:baseline',
    ])
    expect(plan.expectedRuns.map(run => run.ordinal)).toEqual([0, 1, 2, 3])
    expect(parseComparisonPlan(plan)).toEqual(plan)
    expect(() => assertComparisonPlanMatches(plan, inputs)).not.toThrow()
  })

  it('rejects resolved identity drift, suite-order drift, and plan tampering', () => {
    const inputs = fixture()
    expect(() => createComparisonPlan({
      ...inputs,
      candidate: { ...inputs.candidate, catalogId: digest('other-catalog') },
    })).toThrow(/catalog identities differ/u)
    expect(() => createComparisonPlan({ ...inputs, capsules: [] })).toThrow(/suite membership/u)

    const plan = createComparisonPlan(inputs)
    expect(() => parseComparisonPlan({ ...plan, candidateArtifactDigest: digest('tampered') })).toThrow(/does not match/u)
  })
})
