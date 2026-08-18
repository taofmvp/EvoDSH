import { describe, expect, it } from 'vitest'
import { createCompiledG3Candidate } from '../src/evaluation/reference-candidate.js'
import {
  CODING_MULTICAPSULE_FIXTURE_DEFINITIONS,
  CODING_MULTICAPSULE_SUITE_NAME,
  createCodingMulticapsuleEvaluationProfile,
  runCodingMulticapsuleEvaluation,
} from '../src/evaluation/coding-multicapsule-profile.js'
import { createCodingReferenceExecutor } from '../src/evaluation/coding-executor.js'
import { PairedEvaluationRunner, type EvaluationArmExecutor } from '../src/evaluation/runner.js'
import { materializeJson } from '../src/core/json.js'

describe('L1 multi-capsule coding profile', () => {
  it('defines unique content-bound fixtures with the declared encodings and counts', async () => {
    const compiled = await createCompiledG3Candidate()
    const profile = createCodingMulticapsuleEvaluationProfile(compiled.candidate)
    expect(profile.suite.name).toBe(CODING_MULTICAPSULE_SUITE_NAME)
    expect(profile.capsules).toHaveLength(3)
    expect(profile.fixtures).toHaveLength(3)
    expect(new Set(profile.fixtures.map(fixture => fixture.fixtureId)).size).toBe(3)
    expect(new Set(profile.capsules.map(capsule => capsule.capsuleId)).size).toBe(3)

    for (const [index, definition] of CODING_MULTICAPSULE_FIXTURE_DEFINITIONS.entries()) {
      const fixture = profile.fixtures[index]
      const source = fixture?.files.find(file => file.path === 'src/reference.ts')?.content
      expect(source).toBe(definition.source)
      expect(source?.endsWith('\n')).toBe(false)
      expect(source?.endsWith('\r')).toBe(false)
      expect(source?.split(/\r?\n/u).length).toBe(definition.expectedLineCount)
      expect(profile.capsules[index]?.split).toBe(definition.split)
    }
    expect(profile.capsules.map(capsule => capsule.split)).toEqual(['validation', 'validation', 'holdout'])
  })

  it('runs the exact alternating twelve-run matrix with fresh workspaces and protected grading', async () => {
    const compiled = await createCompiledG3Candidate()
    const profile = createCodingMulticapsuleEvaluationProfile(compiled.candidate)
    const evidence = await runCodingMulticapsuleEvaluation(compiled.candidate)
    const report = evidence.report
    expect(report.integrity).toEqual({ status: 'valid', reasons: [] })
    expect(report.decision.status).toBe('eligible')
    expect(report.runs).toHaveLength(12)
    const expectedOrder: string[] = []
    for (let repetition = 0; repetition < 2; repetition += 1) {
      const arms = repetition % 2 === 0 ? ['baseline', 'candidate'] : ['candidate', 'baseline']
      for (const capsuleId of profile.suite.capsuleIds) {
        for (const arm of arms) expectedOrder.push(`${capsuleId}:${repetition}:${arm}`)
      }
    }
    expect(report.runs.map(run => `${run.capsuleId}:${run.repetition}:${run.arm}`)).toEqual(expectedOrder)
    expect(new Set(report.runs.map(run => run.workspaceInstanceId)).size).toBe(12)
    for (const run of report.runs) {
      expect(run.taskOutcome).toBe('success')
      expect(run.cleanup).toBe('passed')
      expect(run.safetyViolations).toEqual([])
      expect(run.metrics.find(metric => metric.name === 'primitiveDispatches')).toMatchObject({ value: 3 })
      expect(run.metrics.find(metric => metric.name === 'failedPrimitiveDispatches')).toMatchObject({ value: 0 })
      expect(run.metrics.find(metric => metric.name === 'modelVisibleToolCalls')).toMatchObject({
        value: run.arm === 'baseline' ? 3 : 2,
      })
      expect(run.metrics.find(metric => metric.name === 'compositeInvocations')).toMatchObject({
        value: run.arm === 'candidate' ? 1 : 0,
      })
    }
    expect(report.comparisonManifest.capsuleIds).toEqual(profile.suite.capsuleIds)
    expect(report.comparisonManifest.workspaceFixtureIds).toEqual(
      [...new Set(profile.fixtures.map(fixture => fixture.fixtureId))].sort(),
    )
    expect(report.comparisonManifest.splits).toEqual(['holdout', 'validation'])
    expect(report.comparisonManifest.runnerIdentities).toEqual(['evodsh-l1-coding-runner-v1'])
    expect(report.comparisonManifest.dshIdentities).toEqual([profile.capsules[0]?.execution.dshIdentity])
    expect(report.comparisonManifest.dependencyLockDigests).toEqual([profile.capsules[0]?.execution.dependencyLockDigest])
    expect(report.comparisonManifest.sourceReferenceIdentities).toEqual([profile.capsules[0]?.execution.sourceReferenceIdentity])
  })

  it('does not expose split, grader, expected, report, or prior outcomes to task actors', async () => {
    const compiled = await createCompiledG3Candidate()
    const profile = createCodingMulticapsuleEvaluationProfile(compiled.candidate)
    const seen: unknown[] = []
    const executor: EvaluationArmExecutor = {
      execute(context) {
        seen.push(context.task)
        context.metrics.recordModelVisibleToolCall({ composite: false })
        return {
          outcome: 'success',
          result: materializeJson({ path: 'src/reference-metadata.ts', lineCount: 0 }).value,
          safetyViolations: [],
          failureReason: null,
        }
      },
    }
    await new PairedEvaluationRunner({ identity: 'evodsh-l1-coding-runner-v1', cancellationGraceMs: 25 }).run({
      plan: profile.plan,
      suite: profile.suite,
      capsules: profile.capsules,
      fixtures: profile.fixtures,
      baseline: profile.baseline,
      candidate: profile.candidate,
      graders: profile.graders,
      executor,
    })
    expect(seen).toHaveLength(12)
    for (const task of seen) {
      expect(Object.keys(task as object).sort()).toEqual(['capsuleId', 'model', 'networkPolicy', 'prompt'])
      expect(JSON.stringify(task)).not.toContain('holdout')
      expect(JSON.stringify(task)).not.toContain('validation')
      expect(JSON.stringify(task)).not.toContain('grader')
      expect(JSON.stringify(task)).not.toContain('expectedLineCount')
      expect(JSON.stringify(task)).not.toContain('prior')
      expect(JSON.stringify(task)).not.toContain('report')
    }
  })

  it('rejects unresolved capsule and workspace mappings before evaluation', async () => {
    const compiled = createCompiledG3Candidate()
    const profile = createCodingMulticapsuleEvaluationProfile(compiled.candidate)
    const runner = new PairedEvaluationRunner({
      identity: 'evodsh-l1-coding-runner-v1',
      cancellationGraceMs: 25,
    })
    const common = {
      plan: profile.plan,
      suite: profile.suite,
      baseline: profile.baseline,
      candidate: profile.candidate,
      graders: profile.graders,
      executor: createCodingReferenceExecutor(compiled.candidate),
    }
    await expect(runner.run({
      ...common,
      capsules: profile.capsules.slice(0, 2),
      fixtures: profile.fixtures,
    })).rejects.toThrow('resolved capsules do not match suite membership')
    await expect(runner.run({
      ...common,
      capsules: profile.capsules,
      fixtures: profile.fixtures.slice(0, 2),
    })).rejects.toThrow('workspace fixture is missing')
  })
})
