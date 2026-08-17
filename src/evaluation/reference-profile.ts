import { type CompiledCandidate } from '../composite/compiler.js'
import {
  FIXTURE_COUNT_INPUT_SCHEMA,
  FIXTURE_COUNT_OUTPUT_SCHEMA,
  FIXTURE_READ_INPUT_SCHEMA,
  FIXTURE_READ_OUTPUT_SCHEMA,
  G2_REFERENCE_PROVIDER_IDENTITY,
} from '../composite/reference-profile.js'
import { jsonDigest } from '../core/json.js'
import { DSH_DEPENDENCY_LOCK_DIGEST, DSH_SOURCE_REFERENCE_IDENTITY } from '../dsh/identity.js'
import {
  createBaselineArtifact,
  createCandidateArtifactDescriptor,
  createEvaluationSuite,
  createTaskCapsule,
  G3_CURATOR_POLICY_ID,
} from './artifacts.js'
import { GraderRegistry, createGraderPolicyDigest } from './grader.js'
import { createComparisonPlan } from './plan.js'
import { createG3ReferenceExecutor, G3_REFERENCE_RUNNER_IDENTITY } from './reference-executor.js'
import { createEvaluationReport, renderEvaluationReportSummary, type EvaluationReport } from './report.js'
import { PairedEvaluationRunner } from './runner.js'
import { createWorkspaceFixture } from './workspace.js'

export const G3_REFERENCE_EVALUATION_CREATED_AT = '2026-08-17T16:00:00Z'

export function createG3ReferenceEvaluationProfile(candidate: CompiledCandidate) {
  const descriptor = createCandidateArtifactDescriptor(candidate)
  const workspace = createWorkspaceFixture([{ path: 'notes.txt', content: 'alpha\nbeta\ngamma' }])
  const graderDigest = createGraderPolicyDigest('line-count-v1', 'line-count-policy-v1', { expected: 3 })
  const graders = new GraderRegistry([{
    id: 'line-count-v1',
    digest: graderDigest,
    grade: ({ result, workspace: graderWorkspace }) => {
      const expected = graderWorkspace.read('notes.txt').split('\n').length
      const value = typeof result === 'object' && result !== null && !Array.isArray(result)
        ? (result as Record<string, unknown>).lineCount
        : undefined
      const actual = typeof value === 'number' ? value : null
      return {
        passed: actual === expected,
        evidence: { invariant: 'line-count-matches-fixture', expected, actual },
      }
    },
  }])
  const primitiveSetDigest = jsonDigest({
    providerIdentity: G2_REFERENCE_PROVIDER_IDENTITY,
    tools: [
      {
        name: 'fixture_count_lines',
        inputSchema: FIXTURE_COUNT_INPUT_SCHEMA,
        outputSchema: FIXTURE_COUNT_OUTPUT_SCHEMA,
      },
      {
        name: 'fixture_read_text',
        inputSchema: FIXTURE_READ_INPUT_SCHEMA,
        outputSchema: FIXTURE_READ_OUTPUT_SCHEMA,
      },
    ],
  })
  const capsule = createTaskCapsule({
    name: 'g3-reference-line-count',
    split: 'validation',
    workspaceFixtureId: workspace.fixtureId,
    task: { prompt: 'Read notes.txt and return its line count.' },
    execution: {
      runnerIdentity: G3_REFERENCE_RUNNER_IDENTITY,
      environmentPolicyId: 'in-memory-workspace-v1',
      networkPolicy: 'deny',
      dshIdentity: descriptor.dshIdentity,
      adapterIdentity: 'dsh-tool-runtime-adapter-v1',
      compilerIdentity: descriptor.compilerIdentity,
      catalogId: descriptor.catalogId,
      primitiveSetDigest,
      dependencyLockDigest: DSH_DEPENDENCY_LOCK_DIGEST,
      sourceReferenceIdentity: DSH_SOURCE_REFERENCE_IDENTITY,
    },
    model: {
      providerIdentity: 'evodsh-fixture-provider-v1',
      modelIdentity: 'deterministic-fixture-actor-v1',
      configDigest: jsonDigest({ actor: 'g3-dsh-read-and-count-v1' }),
    },
    budgets: {
      timeoutMs: 1_000,
      maxModelVisibleToolCalls: 4,
      maxCompositeInvocations: 1,
      maxPrimitiveDispatches: 4,
      maxFailedPrimitiveDispatches: 0,
    },
    graders: graders.policyReferences,
  })
  const suite = createEvaluationSuite({
    name: 'g3-reference-suite-v1',
    capsuleIds: [capsule.capsuleId],
    discoverySourceIds: [...candidate.spec.provenance.sourceTrajectoryIds].sort(),
    repetitions: 2,
    orderPolicy: 'alternating-v1',
    curator: {
      policyId: G3_CURATOR_POLICY_ID,
      maxTaskSuccessRegression: 0,
      minimumCandidateTaskSuccessRate: 1,
      objective: {
        metric: 'modelVisibleToolCalls',
        direction: 'decrease',
        minimumMeanAbsoluteImprovement: 1,
      },
      hardConstraints: {
        maxSafetyViolations: 0,
        maxCleanupFailures: 0,
        maxCandidateFailedPrimitiveDispatches: 0,
      },
    },
  })
  const baseline = createBaselineArtifact({
    dshIdentity: descriptor.dshIdentity,
    catalogId: descriptor.catalogId,
    compositionDigest: jsonDigest({
      profile: 'g3-reference-baseline-v1',
      primitiveSetDigest,
      candidateArtifacts: [],
    }),
    artifactIds: [],
  })
  const plan = createComparisonPlan({ suite, capsules: [capsule], baseline, candidate: descriptor })
  return Object.freeze({ workspace, graders, capsule, suite, baseline, candidate: descriptor, plan })
}

export interface G3ReferenceEvaluationEvidence {
  readonly report: EvaluationReport
  readonly summary: string
}

export async function runG3ReferenceEvaluation(
  candidate: CompiledCandidate,
  createdAt = G3_REFERENCE_EVALUATION_CREATED_AT,
): Promise<G3ReferenceEvaluationEvidence> {
  const profile = createG3ReferenceEvaluationProfile(candidate)
  const runner = new PairedEvaluationRunner({
    identity: G3_REFERENCE_RUNNER_IDENTITY,
    cancellationGraceMs: 25,
  })
  const runs = await runner.run({
    plan: profile.plan,
    suite: profile.suite,
    capsules: [profile.capsule],
    fixtures: [profile.workspace],
    baseline: profile.baseline,
    candidate: profile.candidate,
    graders: profile.graders,
    executor: createG3ReferenceExecutor(candidate),
  })
  const report = createEvaluationReport({
    createdAt,
    plan: profile.plan,
    suite: profile.suite,
    capsules: [profile.capsule],
    baseline: profile.baseline,
    candidate: profile.candidate,
    runs,
  })
  return Object.freeze({ report, summary: renderEvaluationReportSummary(report) })
}
