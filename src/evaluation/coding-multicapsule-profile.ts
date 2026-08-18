import { type CompiledCandidate } from '../composite/compiler.js'
import {
  createEvaluationSuite,
  createTaskCapsule,
  type BaselineArtifact,
  type CandidateArtifactDescriptor,
  type EvaluationSuite,
  type TaskCapsule,
} from './artifacts.js'
import {
  createCodingReferenceEvaluationProfile,
} from './coding-profile.js'
import { createCodingReferenceExecutor, CODING_REFERENCE_RUNNER_IDENTITY } from './coding-executor.js'
import { createEvaluationReport, renderEvaluationReportSummary, type EvaluationReport } from './report.js'
import { PairedEvaluationRunner } from './runner.js'
import { createComparisonPlan, type ComparisonPlan } from './plan.js'
import { createWorkspaceFixture, type WorkspaceFixtureArtifact } from './workspace.js'

export const CODING_MULTICAPSULE_EVALUATION_CREATED_AT = '2026-08-18T00:00:00Z'
export const CODING_MULTICAPSULE_SUITE_NAME = 'l1-coding-multicapsule-suite-v1'

export interface CodingMulticapsuleFixtureDefinition {
  readonly name: string
  readonly split: 'validation' | 'holdout'
  readonly source: string
  readonly expectedLineCount: number
}

/** Maintainer-authored, immutable source matrix. These values are not actor inputs. */
export const CODING_MULTICAPSULE_FIXTURE_DEFINITIONS: readonly CodingMulticapsuleFixtureDefinition[] = Object.freeze([
  Object.freeze({
    name: 'l1-coding-single-line',
    split: 'validation',
    source: 'export const answer = 42',
    expectedLineCount: 1,
  }),
  Object.freeze({
    name: 'l1-coding-three-line',
    split: 'validation',
    source: 'export function greet(name: string): string {\n  return `Hello, ${name}!`\n}',
    expectedLineCount: 3,
  }),
  Object.freeze({
    name: 'l1-coding-five-line-crlf',
    split: 'holdout',
    source: "export const values = [\r\n  'alpha',\r\n  'beta',\r\n  'gamma',\r\n]",
    expectedLineCount: 5,
  }),
])

export interface CodingMulticapsuleEvaluationProfile {
  readonly fixtures: readonly WorkspaceFixtureArtifact[]
  readonly graders: ReturnType<typeof createCodingReferenceEvaluationProfile>['graders']
  readonly capsules: readonly TaskCapsule[]
  readonly suite: EvaluationSuite
  readonly baseline: BaselineArtifact
  readonly candidate: CandidateArtifactDescriptor
  readonly plan: ComparisonPlan
}

function createFixture(definition: CodingMulticapsuleFixtureDefinition): WorkspaceFixtureArtifact {
  return createWorkspaceFixture([
    { path: 'src/reference.ts', content: definition.source },
    { path: 'src/reference-metadata.ts', content: 'export const SOURCE_LINE_COUNT = 0' },
  ])
}

/** Build the three-capsule matrix while reusing the exact Spec 0004 trusted profile contracts. */
export function createCodingMulticapsuleEvaluationProfile(
  candidate: CompiledCandidate,
): CodingMulticapsuleEvaluationProfile {
  const single = createCodingReferenceEvaluationProfile(candidate)
  const fixtures = CODING_MULTICAPSULE_FIXTURE_DEFINITIONS.map(createFixture)
  const capsules = fixtures.map((fixture, index) => {
    const definition = CODING_MULTICAPSULE_FIXTURE_DEFINITIONS[index]
    if (definition === undefined) throw new Error(`missing coding fixture definition at index ${index}`)
    return createTaskCapsule({
      name: definition.name,
      split: definition.split,
      workspaceFixtureId: fixture.fixtureId,
      task: single.capsule.task,
      execution: single.capsule.execution,
      model: single.capsule.model,
      budgets: single.capsule.budgets,
      graders: single.capsule.graders,
    })
  })
  const descriptor = single.candidate
  const suite = createEvaluationSuite({
    name: CODING_MULTICAPSULE_SUITE_NAME,
    capsuleIds: capsules.map(capsule => capsule.capsuleId),
    discoverySourceIds: [...candidate.spec.provenance.sourceTrajectoryIds].sort(),
    repetitions: 2,
    orderPolicy: 'alternating-v1',
    curator: single.suite.curator,
  })
  const baseline = single.baseline
  const plan = createComparisonPlan({ suite, capsules, baseline, candidate: descriptor })
  return Object.freeze({
    fixtures: Object.freeze(fixtures),
    graders: single.graders,
    capsules: Object.freeze(capsules),
    suite,
    baseline,
    candidate: descriptor,
    plan,
  })
}

export interface CodingMulticapsuleEvaluationEvidence {
  readonly report: EvaluationReport
  readonly summary: string
}

export async function runCodingMulticapsuleEvaluation(
  candidate: CompiledCandidate,
  createdAt = CODING_MULTICAPSULE_EVALUATION_CREATED_AT,
): Promise<CodingMulticapsuleEvaluationEvidence> {
  const profile = createCodingMulticapsuleEvaluationProfile(candidate)
  const runner = new PairedEvaluationRunner({
    identity: CODING_REFERENCE_RUNNER_IDENTITY,
    cancellationGraceMs: 25,
  })
  const runs = await runner.run({
    plan: profile.plan,
    suite: profile.suite,
    capsules: profile.capsules,
    fixtures: profile.fixtures,
    baseline: profile.baseline,
    candidate: profile.candidate,
    graders: profile.graders,
    executor: createCodingReferenceExecutor(candidate),
  })
  const report = createEvaluationReport({
    createdAt,
    plan: profile.plan,
    suite: profile.suite,
    capsules: profile.capsules,
    baseline: profile.baseline,
    candidate: profile.candidate,
    runs,
  })
  return Object.freeze({ report, summary: renderEvaluationReportSummary(report) })
}
