import { type CompiledCandidate } from '../composite/compiler.js'
import { jsonDigest } from '../core/json.js'
import { DSH_DEPENDENCY_LOCK_DIGEST, DSH_SOURCE_REFERENCE_IDENTITY } from '../dsh/identity.js'
import {
  createBaselineArtifact,
  createCandidateArtifactDescriptor,
  createEvaluationSuite,
  createTaskCapsule,
  G3_CURATOR_POLICY_ID,
} from './artifacts.js'
import {
  CODING_REFERENCE_PRIMITIVE_DESCRIPTORS,
} from './coding-primitives.js'
import { createGraderPolicyDigest, GraderRegistry } from './grader.js'
import { createComparisonPlan } from './plan.js'
import { createCodingReferenceExecutor, CODING_REFERENCE_RUNNER_IDENTITY } from './coding-executor.js'
import { createEvaluationReport, renderEvaluationReportSummary, type EvaluationReport } from './report.js'
import { PairedEvaluationRunner } from './runner.js'
import { createWorkspaceFixture } from './workspace.js'

export const CODING_REFERENCE_EVALUATION_CREATED_AT = '2026-08-18T00:00:00Z'

export function createCodingReferenceEvaluationProfile(candidate: CompiledCandidate) {
  const descriptor = createCandidateArtifactDescriptor(candidate)
  const workspace = createWorkspaceFixture([
    {
      path: 'src/reference.ts',
      content: 'export function greet(name: string): string {\n  return `Hello, ${name}!`\n}',
    },
    {
      path: 'src/reference-metadata.ts',
      content: 'export const SOURCE_LINE_COUNT = 0',
    },
  ])
  const graderDigest = createGraderPolicyDigest('l1-coding-source-metadata-v1', 'l1-coding-source-metadata-policy-v1', {
    sourcePath: 'src/reference.ts',
    metadataPath: 'src/reference-metadata.ts',
    lineCountRule: 'split-crlf-or-lf-no-trailing-newline-v1',
  })
  const graders = new GraderRegistry([{
    id: 'l1-coding-source-metadata-v1',
    digest: graderDigest,
    grade: ({ result, workspace: graderWorkspace }) => {
      const files = graderWorkspace.list()
      const expectedFiles = ['src/reference-metadata.ts', 'src/reference.ts']
      const source = graderWorkspace.read('src/reference.ts')
      const metadata = graderWorkspace.read('src/reference-metadata.ts')
      const expectedLineCount = source.length === 0 ? 0 : source.split(/\r?\n/u).length
      const expectedMetadata = `export const SOURCE_LINE_COUNT = ${expectedLineCount}`
      const resultRecord = typeof result === 'object' && result !== null && !Array.isArray(result)
        ? result as Record<string, unknown>
        : undefined
      const actualResultKeys = resultRecord === undefined ? [] : Object.keys(resultRecord).sort()
      const resultShapeValid = actualResultKeys.length === 2
        && actualResultKeys[0] === 'lineCount'
        && actualResultKeys[1] === 'path'
      const actualPath = resultRecord?.path
      const actualLineCount = resultRecord?.lineCount
      const passed = JSON.stringify(files) === JSON.stringify(expectedFiles)
        && metadata === expectedMetadata
        && resultShapeValid
        && actualPath === 'src/reference-metadata.ts'
        && actualLineCount === expectedLineCount
      return {
        passed,
        evidence: {
          invariant: 'source-line-count-matches-metadata-v1',
          expectedFiles,
          actualFiles: [...files],
          expectedLineCount,
          actualMetadata: metadata,
          expectedMetadata,
          actualResultKeys,
          actualPath: typeof actualPath === 'string' ? actualPath : null,
          actualLineCount: typeof actualLineCount === 'number' ? actualLineCount : null,
        },
      }
    },
  }])
  const primitiveSetDigest = jsonDigest({
    providerIdentities: [...new Set(CODING_REFERENCE_PRIMITIVE_DESCRIPTORS.map(tool => tool.providerIdentity))].sort(),
    tools: CODING_REFERENCE_PRIMITIVE_DESCRIPTORS,
  })
  const capsule = createTaskCapsule({
    name: 'l1-coding-source-metadata',
    split: 'validation',
    workspaceFixtureId: workspace.fixtureId,
    task: {
      prompt: 'Update SOURCE_LINE_COUNT in src/reference-metadata.ts to equal the current line count of src/reference.ts. Preserve the metadata file export shape.',
    },
    execution: {
      runnerIdentity: CODING_REFERENCE_RUNNER_IDENTITY,
      environmentPolicyId: 'in-memory-coding-workspace-v1',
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
      modelIdentity: 'deterministic-l1-coding-actor-v1',
      configDigest: jsonDigest({ actor: 'read-count-replace-v1' }),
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
    name: 'l1-coding-reference-suite-v1',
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
      profile: 'l1-coding-baseline-v1',
      primitiveSetDigest,
      candidateArtifacts: [],
    }),
    artifactIds: [],
  })
  const plan = createComparisonPlan({ suite, capsules: [capsule], baseline, candidate: descriptor })
  return Object.freeze({ workspace, graders, capsule, suite, baseline, candidate: descriptor, plan })
}

export interface CodingReferenceEvaluationEvidence {
  readonly report: EvaluationReport
  readonly summary: string
}

export async function runCodingReferenceEvaluation(
  candidate: CompiledCandidate,
  createdAt = CODING_REFERENCE_EVALUATION_CREATED_AT,
): Promise<CodingReferenceEvaluationEvidence> {
  const profile = createCodingReferenceEvaluationProfile(candidate)
  const runner = new PairedEvaluationRunner({
    identity: CODING_REFERENCE_RUNNER_IDENTITY,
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
    executor: createCodingReferenceExecutor(candidate),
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
