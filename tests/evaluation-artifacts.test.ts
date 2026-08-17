import { describe, expect, it } from 'vitest'
import {
  G3_CURATOR_POLICY_ID,
  createBaselineArtifact,
  createEvaluationSuite,
  createTaskCapsule,
  parseBaselineArtifact,
  parseEvaluationSuite,
  parseTaskCapsule,
  type TaskCapsuleInput,
} from '../src/evaluation/artifacts.js'
import { jsonDigest } from '../src/core/json.js'

const digest = (label: string): string => jsonDigest({ label })

function capsuleInput(): TaskCapsuleInput {
  return {
    name: 'count fixture lines',
    split: 'validation',
    workspaceFixtureId: digest('workspace'),
    task: { prompt: 'Read notes.txt and return its line count.' },
    execution: {
      runnerIdentity: 'evodsh-g3-runner-v1',
      environmentPolicyId: 'in-memory-workspace-v1',
      networkPolicy: 'deny',
      dshIdentity: 'dsh-package-family:0.1.0-rc.6',
      adapterIdentity: 'dsh-tool-runtime-adapter-v1',
      compilerIdentity: 'l1-composite-compiler-v1',
      catalogId: digest('catalog'),
      primitiveSetDigest: digest('primitive-set'),
      dependencyLockDigest: digest('dependency-lock'),
      sourceReferenceIdentity: 'deepseek-harness-source-reference:test',
    },
    model: {
      providerIdentity: 'evodsh-fixture-provider-v1',
      modelIdentity: 'deterministic-fixture-actor-v1',
      configDigest: digest('model-config'),
    },
    budgets: {
      timeoutMs: 1_000,
      maxModelVisibleToolCalls: 4,
      maxCompositeInvocations: 1,
      maxPrimitiveDispatches: 4,
      maxFailedPrimitiveDispatches: 0,
    },
    graders: [{ policyId: 'line-count-v1', policyDigest: digest('grader'), role: 'task-success' }],
  }
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

describe('G3 evaluation artifacts', () => {
  it('creates content-bound, detached, frozen capsules, suites, and baselines', () => {
    const input = capsuleInput()
    const capsule = createTaskCapsule(input)
    ;(input as unknown as { task: { prompt: string } }).task.prompt = 'mutated'
    expect(capsule.task.prompt).toBe('Read notes.txt and return its line count.')
    expect(Object.isFrozen(capsule)).toBe(true)
    expect(Object.isFrozen(capsule.execution)).toBe(true)

    const suite = createEvaluationSuite({
      name: 'g3-reference-suite',
      capsuleIds: [capsule.capsuleId],
      discoverySourceIds: [digest('trajectory')],
      repetitions: 2,
      orderPolicy: 'alternating-v1',
      curator: {
        policyId: G3_CURATOR_POLICY_ID,
        maxTaskSuccessRegression: 0,
        minimumCandidateTaskSuccessRate: 1,
        objective: { metric: 'modelVisibleToolCalls', direction: 'decrease', minimumMeanAbsoluteImprovement: 1 },
        hardConstraints: {
          maxSafetyViolations: 0,
          maxCleanupFailures: 0,
          maxCandidateFailedPrimitiveDispatches: 0,
        },
      },
    })
    const baseline = createBaselineArtifact({
      dshIdentity: capsule.execution.dshIdentity,
      catalogId: capsule.execution.catalogId,
      compositionDigest: digest('baseline-composition'),
      artifactIds: [],
    })
    expect(parseTaskCapsule(capsule)).toEqual(capsule)
    expect(parseEvaluationSuite(suite)).toEqual(suite)
    expect(parseBaselineArtifact(baseline)).toEqual(baseline)
  })

  it('rejects unknown fields, identity tampering, grader drift shapes, and mutable policy thresholds', () => {
    const capsule = createTaskCapsule(capsuleInput())
    expect(() => parseTaskCapsule({ ...capsule, extra: true })).toThrow(/unknown or missing/u)
    expect(() => parseTaskCapsule({ ...capsule, name: 'tampered' })).toThrow(/does not match/u)
    expect(() => createTaskCapsule({ ...capsuleInput(), graders: [] })).toThrow(/at least one/u)
    expect(() => createTaskCapsule({
      ...capsuleInput(),
      execution: { ...capsuleInput().execution, networkPolicy: 'allow' as never },
    })).toThrow(/must be deny/u)

    const suiteInput = {
      name: 'g3-reference-suite',
      capsuleIds: [capsule.capsuleId],
      discoverySourceIds: [],
      repetitions: 2 as const,
      orderPolicy: 'alternating-v1' as const,
      curator: {
        policyId: G3_CURATOR_POLICY_ID,
        maxTaskSuccessRegression: 0 as const,
        minimumCandidateTaskSuccessRate: 1 as const,
        objective: { metric: 'modelVisibleToolCalls' as const, direction: 'decrease' as const, minimumMeanAbsoluteImprovement: 1 as const },
        hardConstraints: {
          maxSafetyViolations: 0 as const,
          maxCleanupFailures: 0 as const,
          maxCandidateFailedPrimitiveDispatches: 0 as const,
        },
      },
    }
    const suite = createEvaluationSuite(suiteInput)
    const tampered = clone(suite) as unknown as Record<string, unknown>
    ;(tampered.curator as Record<string, unknown>).maxTaskSuccessRegression = 1
    expect(() => parseEvaluationSuite(tampered)).toThrow(/must be 0/u)
  })
})
