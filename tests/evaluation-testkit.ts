import { jsonDigest } from '../src/core/json.js'
import {
  G3_CURATOR_POLICY_ID,
  createBaselineArtifact,
  createEvaluationSuite,
  createTaskCapsule,
  parseCandidateArtifactDescriptor,
  type CandidateArtifactDescriptor,
  type EvaluationBudgets,
} from '../src/evaluation/artifacts.js'
import { GraderRegistry, createGraderPolicyDigest } from '../src/evaluation/grader.js'
import { createComparisonPlan } from '../src/evaluation/plan.js'
import { G3_REFERENCE_RUNNER_IDENTITY } from '../src/evaluation/reference-executor.js'
import type { EvaluationArmExecutor } from '../src/evaluation/runner.js'
import { createWorkspaceFixture } from '../src/evaluation/workspace.js'

export const referenceRunnerIdentity = G3_REFERENCE_RUNNER_IDENTITY
export const referenceCatalogId = jsonDigest({ catalog: 'g3-reference' })
export const referenceDshIdentity = 'dsh-package-family:0.1.0-rc.6'

export function createEvaluationFixture(options: {
  readonly budgets?: Partial<EvaluationBudgets>
  readonly candidate?: CandidateArtifactDescriptor
} = {}) {
  const dshIdentity = options.candidate?.dshIdentity ?? referenceDshIdentity
  const catalogId = options.candidate?.catalogId ?? referenceCatalogId
  const compilerIdentity = options.candidate?.compilerIdentity ?? 'l1-composite-compiler-v1'
  const workspace = createWorkspaceFixture([{ path: 'notes.txt', content: 'alpha\nbeta\ngamma' }])
  const graderDigest = createGraderPolicyDigest('line-count-v1', 'line-count-policy-v1', { expected: 3 })
  const graders = new GraderRegistry([{
    id: 'line-count-v1',
    digest: graderDigest,
    grade: ({ result, workspace: graderWorkspace }) => {
      const expected = graderWorkspace.read('notes.txt').split('\n').length
      const actualValue = typeof result === 'object' && result !== null && !Array.isArray(result)
        ? (result as Record<string, unknown>).lineCount
        : undefined
      const actual = typeof actualValue === 'number' ? actualValue : null
      return { passed: actual === expected, evidence: { invariant: 'line-count-matches-fixture', expected, actual: actual ?? null } }
    },
  }])
  const budgets: EvaluationBudgets = {
    timeoutMs: options.budgets?.timeoutMs ?? 1_000,
    maxModelVisibleToolCalls: options.budgets?.maxModelVisibleToolCalls ?? 4,
    maxCompositeInvocations: options.budgets?.maxCompositeInvocations ?? 1,
    maxPrimitiveDispatches: options.budgets?.maxPrimitiveDispatches ?? 4,
    maxFailedPrimitiveDispatches: options.budgets?.maxFailedPrimitiveDispatches ?? 0,
  }
  const capsule = createTaskCapsule({
    name: 'count fixture lines',
    split: 'validation',
    workspaceFixtureId: workspace.fixtureId,
    task: { prompt: 'Read notes.txt and return its line count.' },
    execution: {
      runnerIdentity: referenceRunnerIdentity,
      environmentPolicyId: 'in-memory-workspace-v1',
      networkPolicy: 'deny',
      dshIdentity,
      adapterIdentity: 'dsh-tool-runtime-adapter-v1',
      compilerIdentity,
      catalogId,
      primitiveSetDigest: jsonDigest({ tools: ['fixture_count_lines', 'fixture_read_text'] }),
      dependencyLockDigest: jsonDigest({ lockfile: 'test-fixture' }),
      sourceReferenceIdentity: 'deepseek-harness-source-reference:test',
    },
    model: {
      providerIdentity: 'evodsh-fixture-provider-v1',
      modelIdentity: 'deterministic-fixture-actor-v1',
      configDigest: jsonDigest({ actor: 'read-and-count-v1' }),
    },
    budgets,
    graders: graders.policyReferences,
  })
  const suite = createEvaluationSuite({
    name: 'g3-reference-suite',
    capsuleIds: [capsule.capsuleId],
    discoverySourceIds: [],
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
    dshIdentity,
    catalogId,
    compositionDigest: jsonDigest({ composition: 'fixture-primitives-only' }),
    artifactIds: [],
  })
  const candidate = options.candidate ?? parseCandidateArtifactDescriptor({
    schemaVersion: 1,
    candidateId: jsonDigest({ candidate: 'fixture-read-and-count' }),
    artifactDigest: jsonDigest({ artifact: 'fixture-read-and-count' }),
    specDigest: jsonDigest({ spec: 'fixture-read-and-count' }),
    compilerIdentity,
    catalogId,
    dshIdentity,
    capabilities: ['filesystem.read', 'pure.compute'],
  })
  const plan = createComparisonPlan({ suite, capsules: [capsule], baseline, candidate })
  return { workspace, graders, capsule, suite, baseline, candidate, plan }
}

export const successfulReferenceExecutor: EvaluationArmExecutor = {
  execute(context) {
    if (context.arm === 'baseline') {
      context.metrics.recordModelVisibleToolCall({ composite: false })
      context.metrics.recordPrimitiveDispatch()
      context.metrics.recordModelVisibleToolCall({ composite: false })
      context.metrics.recordPrimitiveDispatch()
    } else {
      context.metrics.recordModelVisibleToolCall({ composite: true })
      context.metrics.recordPrimitiveDispatch()
      context.metrics.recordPrimitiveDispatch()
    }
    const lineCount = context.workspace.read('notes.txt').split('\n').length
    context.workspace.write('run-marker.txt', context.arm)
    return { outcome: 'success', result: { lineCount }, safetyViolations: [], failureReason: null }
  },
}
