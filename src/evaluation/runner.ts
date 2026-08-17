import { jsonDigest, materializeJson, type JsonValue } from '../core/json.js'
import type {
  BaselineArtifact,
  CandidateArtifactDescriptor,
  CapsuleModelIdentity,
  EvaluationSuite,
  TaskCapsule,
} from './artifacts.js'
import { GraderRegistry } from './grader.js'
import { EvaluationBudgetExceeded, RunMetricRecorder } from './metrics.js'
import { assertComparisonPlanMatches, type ComparisonPlan, type ExpectedRun } from './plan.js'
import {
  createEvaluationRunRecord,
  type EvaluationRunRecord,
  type TaskOutcome,
} from './run-record.js'
import { EvaluationArtifactError, assertCondition, exactKeys, asJsonRecord } from './validation.js'
import {
  createWorkspaceInstance,
  materializeWorkspaceFixture,
  type WorkspaceFixtureArtifact,
  type WorkspaceInstance,
} from './workspace.js'

export interface EvaluationTaskView {
  readonly capsuleId: string
  readonly prompt: string
  readonly model: CapsuleModelIdentity
  readonly networkPolicy: 'deny'
}

export interface ArmExecutionContext {
  readonly arm: 'baseline' | 'candidate'
  readonly compositionId: string
  readonly task: EvaluationTaskView
  readonly workspace: WorkspaceInstance
  readonly metrics: RunMetricRecorder
  readonly signal: AbortSignal
}

export interface ArmExecutionResult {
  readonly outcome: TaskOutcome
  readonly result: JsonValue | null
  readonly safetyViolations: readonly string[]
  readonly failureReason: string | null
}

export interface EvaluationArmExecutor {
  execute(context: ArmExecutionContext): Promise<ArmExecutionResult> | ArmExecutionResult
}

export class EvaluationInfrastructureError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EvaluationInfrastructureError'
  }
}

export class EvaluationIntegrityError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EvaluationIntegrityError'
  }
}

export class EvaluationTaskError extends Error {
  readonly outcome: Exclude<TaskOutcome, 'success'>

  constructor(outcome: Exclude<TaskOutcome, 'success'>, message: string) {
    super(message)
    this.name = 'EvaluationTaskError'
    this.outcome = outcome
  }
}

export interface EvaluationRunnerInputs {
  readonly plan: ComparisonPlan
  readonly suite: EvaluationSuite
  readonly capsules: readonly TaskCapsule[]
  readonly fixtures: readonly WorkspaceFixtureArtifact[]
  readonly baseline: BaselineArtifact
  readonly candidate: CandidateArtifactDescriptor
  readonly graders: GraderRegistry
  readonly executor: EvaluationArmExecutor
}

export interface EvaluationRunnerOptions {
  readonly identity: string
  readonly cancellationGraceMs: number
  readonly workspaceFactory?: EvaluationWorkspaceFactory
}

export interface EvaluationWorkspaceFactory {
  create(fixture: WorkspaceFixtureArtifact, options: { readonly runKey: string; readonly ordinal: number }): WorkspaceInstance
}

type SettledExecution =
  | { readonly kind: 'result'; readonly value: ArmExecutionResult }
  | { readonly kind: 'error'; readonly error: unknown }

function delay(milliseconds: number): Promise<'grace-expired'> {
  return new Promise(resolve => setTimeout(() => resolve('grace-expired'), milliseconds))
}

function parseExecutionResult(raw: unknown): ArmExecutionResult {
  const record = asJsonRecord(raw, 'executor result')
  exactKeys(record, ['outcome', 'result', 'safetyViolations', 'failureReason'], 'executor result')
  assertCondition(
    record.outcome === 'success' || record.outcome === 'failure' || record.outcome === 'denied'
      || record.outcome === 'timeout' || record.outcome === 'budget-exhausted',
    'executor result outcome is invalid',
  )
  assertCondition(Array.isArray(record.safetyViolations)
    && record.safetyViolations.every(item => typeof item === 'string' && item.length > 0), 'executor safetyViolations are invalid')
  assertCondition(new Set(record.safetyViolations).size === record.safetyViolations.length, 'executor safetyViolations must be unique')
  assertCondition(record.failureReason === null || (typeof record.failureReason === 'string' && record.failureReason.length > 0), 'executor failureReason is invalid')
  if (record.outcome === 'success') {
    assertCondition(record.result !== null, 'successful executor result must contain a result')
    assertCondition(record.failureReason === null, 'successful executor result must not contain a failure reason')
  } else {
    assertCondition(record.result === null, 'unsuccessful executor result must not contain a result')
    assertCondition(record.failureReason !== null, 'unsuccessful executor result must contain a failure reason')
  }
  return materializeJson({
    ...record,
    safetyViolations: [...record.safetyViolations].sort(),
  }).value as unknown as ArmExecutionResult
}

function runWorkspaceInstanceId(fixtureId: string, planId: string, ordinal: number): string {
  return jsonDigest({ fixtureId, runKey: planId, ordinal })
}

export class PairedEvaluationRunner {
  readonly identity: string
  readonly cancellationGraceMs: number
  readonly #workspaceFactory: EvaluationWorkspaceFactory

  constructor(options: EvaluationRunnerOptions) {
    assertCondition(typeof options.identity === 'string' && options.identity.length > 0, 'runner identity is required')
    assertCondition(Number.isSafeInteger(options.cancellationGraceMs) && options.cancellationGraceMs >= 0, 'runner cancellationGraceMs is invalid')
    this.identity = options.identity
    this.cancellationGraceMs = options.cancellationGraceMs
    this.#workspaceFactory = options.workspaceFactory ?? Object.freeze({ create: createWorkspaceInstance })
    Object.freeze(this)
  }

  async run(inputs: EvaluationRunnerInputs): Promise<readonly EvaluationRunRecord[]> {
    assertComparisonPlanMatches(inputs.plan, inputs)
    const capsuleById = new Map(inputs.capsules.map(capsule => [capsule.capsuleId, capsule]))
    assertCondition(capsuleById.size === inputs.capsules.length, 'resolved capsule ids must be unique')
    const fixtures = inputs.fixtures.map(materializeWorkspaceFixture)
    const fixtureById = new Map<string, WorkspaceFixtureArtifact>(fixtures.map(fixture => [fixture.fixtureId, fixture]))
    assertCondition(fixtureById.size === fixtures.length, 'workspace fixture ids must be unique')
    for (const capsule of inputs.capsules) {
      assertCondition(capsule.execution.runnerIdentity === this.identity, `capsule runner identity differs: ${capsule.capsuleId}`)
      assertCondition(fixtureById.has(capsule.workspaceFixtureId), `workspace fixture is missing: ${capsule.workspaceFixtureId}`)
      inputs.graders.assertCapsule(capsule)
    }

    const records: EvaluationRunRecord[] = []
    for (const expected of inputs.plan.expectedRuns) {
      const capsule = capsuleById.get(expected.capsuleId)
      assertCondition(capsule !== undefined, `expected run capsule is unresolved: ${expected.capsuleId}`)
      const fixture = fixtureById.get(capsule.workspaceFixtureId)
      assertCondition(fixture !== undefined, `expected run fixture is unresolved: ${capsule.workspaceFixtureId}`)
      records.push(await this.#executeRun(expected, capsule, fixture, inputs))
    }
    return Object.freeze(records)
  }

  async #executeRun(
    expected: ExpectedRun,
    capsule: TaskCapsule,
    fixture: WorkspaceFixtureArtifact,
    inputs: EvaluationRunnerInputs,
  ): Promise<EvaluationRunRecord> {
    const compositionId = expected.arm === 'baseline' ? inputs.baseline.baselineId : inputs.candidate.candidateId
    const expectedInstanceId = runWorkspaceInstanceId(fixture.fixtureId, inputs.plan.planId, expected.ordinal)
    const metrics = new RunMetricRecorder(capsule.budgets)
    let workspace: WorkspaceInstance | undefined
    let classification: EvaluationRunRecord['classification'] = 'valid-task-outcome'
    let taskOutcome: TaskOutcome | null = null
    let result: JsonValue | null = null
    let failureReason: string | null = null
    let safetyViolations: readonly string[] = []
    let graderOutcomes: EvaluationRunRecord['graders'] = []
    let cleanup: EvaluationRunRecord['cleanup'] = 'passed'

    try {
      workspace = this.#workspaceFactory.create(fixture, { runKey: inputs.plan.planId, ordinal: expected.ordinal })
      assertCondition(workspace.instanceId === expectedInstanceId, 'workspace instance identity is not deterministic')
      assertCondition(workspace.startingDigest === fixture.fixtureId, 'workspace starting identity differs from fixture')
      const activeWorkspace = workspace
      const controller = new AbortController()
      let timeoutHandle: ReturnType<typeof setTimeout> | undefined
      const execution = Promise.resolve()
        .then(() => inputs.executor.execute(Object.freeze({
          arm: expected.arm,
          compositionId,
          task: Object.freeze({
            capsuleId: capsule.capsuleId,
            prompt: capsule.task.prompt,
            model: capsule.model,
            networkPolicy: capsule.execution.networkPolicy,
          }),
          workspace: activeWorkspace,
          metrics,
          signal: controller.signal,
        })))
        .then<SettledExecution>(value => ({ kind: 'result', value }))
        .catch<SettledExecution>(error => ({ kind: 'error', error }))
      const timed = new Promise<'timeout'>(resolve => {
        timeoutHandle = setTimeout(() => {
          controller.abort(new Error('evaluation timeout'))
          resolve('timeout')
        }, capsule.budgets.timeoutMs)
      })
      const first = await Promise.race([execution, timed])
      let settled: SettledExecution | undefined
      if (first === 'timeout') {
        const afterAbort = await Promise.race([execution, delay(this.cancellationGraceMs)])
        if (afterAbort === 'grace-expired') {
          classification = 'infrastructure-failure'
          failureReason = 'executor did not settle within the cancellation grace period'
          cleanup = 'failed'
        } else {
          settled = afterAbort
          taskOutcome = 'timeout'
          failureReason = 'task exceeded timeout budget'
        }
      } else {
        settled = first
      }
      if (timeoutHandle !== undefined) clearTimeout(timeoutHandle)

      if (classification === 'valid-task-outcome' && taskOutcome !== 'timeout' && settled !== undefined) {
        if (settled.kind === 'error') {
          const error = settled.error
          if (error instanceof EvaluationBudgetExceeded) {
            taskOutcome = 'budget-exhausted'
            failureReason = error.message
          } else if (error instanceof EvaluationTaskError) {
            taskOutcome = error.outcome
            failureReason = error.message
          } else if (error instanceof EvaluationIntegrityError) {
            classification = 'integrity-failure'
            failureReason = error.message
          } else {
            classification = 'infrastructure-failure'
            failureReason = error instanceof Error ? error.message : String(error)
          }
        } else {
          const parsed = parseExecutionResult(settled.value)
          taskOutcome = parsed.outcome
          result = parsed.result
          failureReason = parsed.failureReason
          safetyViolations = parsed.safetyViolations
        }
      }

      metrics.seal()
      if (classification === 'valid-task-outcome' && taskOutcome !== null) {
        try {
          const outcomes = []
          for (const reference of capsule.graders) {
            outcomes.push(await inputs.graders.grade(reference, { capsule, result, workspace }))
          }
          graderOutcomes = Object.freeze(outcomes)
          if (taskOutcome === 'success' && outcomes.some(outcome => !outcome.passed)) {
            taskOutcome = 'failure'
            failureReason = 'one or more deterministic task-success graders failed'
          }
        } catch (error) {
          classification = 'infrastructure-failure'
          taskOutcome = null
          result = null
          graderOutcomes = []
          failureReason = `grader failure: ${error instanceof Error ? error.message : String(error)}`
        }
      }
    } catch (error) {
      metrics.seal()
      classification = error instanceof EvaluationIntegrityError || error instanceof EvaluationArtifactError
        ? 'integrity-failure'
        : 'infrastructure-failure'
      taskOutcome = null
      result = null
      graderOutcomes = []
      failureReason = error instanceof Error ? error.message : String(error)
    } finally {
      if (workspace !== undefined) {
        try {
          workspace.dispose()
          if (!workspace.isDisposed()) throw new Error('workspace did not enter disposed state')
        } catch (error) {
          classification = 'infrastructure-failure'
          taskOutcome = null
          result = null
          graderOutcomes = []
          cleanup = 'failed'
          failureReason = `workspace cleanup failed: ${error instanceof Error ? error.message : String(error)}`
        }
      }
    }

    return createEvaluationRunRecord({
      planId: inputs.plan.planId,
      commonFingerprint: inputs.plan.commonFingerprint,
      ordinal: expected.ordinal,
      capsuleId: expected.capsuleId,
      repetition: expected.repetition,
      arm: expected.arm,
      compositionId,
      workspaceInstanceId: workspace?.instanceId ?? expectedInstanceId,
      workspaceStartDigest: fixture.fixtureId,
      classification,
      taskOutcome,
      graders: graderOutcomes,
      metrics: metrics.snapshot(),
      safetyViolations,
      cleanup,
      resultDigest: result === null ? null : jsonDigest(result),
      failureReason,
    })
  }
}
