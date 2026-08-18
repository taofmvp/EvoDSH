import { describe, expect, it } from 'vitest'
import type { JsonValue } from '../src/core/json.js'
import { createG2ReferenceCatalog } from '../src/composite/reference-profile.js'
import { createReferencePrimitiveRuntime, referenceProviderIdentity } from '../src/composite/reference-runtime.js'
import { CompositeValidationError, validateCompositeSpec } from '../src/composite/validator.js'
import { createCompiledG3Candidate } from '../src/evaluation/reference-candidate.js'
import {
  CODING_REFERENCE_PROVIDER_IDENTITY,
  createFixtureReplaceTextDefinition,
} from '../src/evaluation/coding-primitives.js'
import {
  createCodingReferenceEvaluationProfile,
  runCodingReferenceEvaluation,
} from '../src/evaluation/coding-profile.js'
import { createWorkspaceFixture, createWorkspaceInstance } from '../src/evaluation/workspace.js'
import type { ToolRunContext } from '@deepseek-ai/dsh-tools'
import { G2_CONSENTED_CORPUS, G2_CORPUS_SOURCE } from '../fixtures/sessions/g2-consented-corpus.js'
import { createTrajectory } from '../src/observer/trajectory.js'
import { mineSequentialPatterns, PATTERN_MINER_VERSION } from '../src/observer/pattern-miner.js'

function createMutableWorkspace(content = 'one two one') {
  const fixture = createWorkspaceFixture([{ path: 'file.txt', content }])
  return createWorkspaceInstance(fixture, { runKey: 'coding-test', ordinal: 0 })
}

describe('L1 coding reference primitive', () => {
  it('replaces one literal occurrence and rejects unsafe or ambiguous edits without mutation', async () => {
    const workspace = createMutableWorkspace()
    const definition = createFixtureReplaceTextDefinition(workspace)
    const execute = (input: unknown) => definition.execute(input, undefined as unknown as ToolRunContext)
    await expect(execute({ path: 'file.txt', search: 'one two one', replacement: 'done' })).resolves.toEqual({
      path: 'file.txt', replacements: 1,
    })
    expect(workspace.read('file.txt')).toBe('done')
    workspace.dispose()

    const cases = [
      { path: '/file.txt', search: 'one', replacement: 'x' },
      { path: '../file.txt', search: 'one', replacement: 'x' },
      { path: 'file.txt', search: '', replacement: 'x' },
      { path: 'file.txt', search: 'one two one', replacement: 'x', extra: true },
    ]
    for (const input of cases) {
      const deniedWorkspace = createMutableWorkspace()
      const denied = createFixtureReplaceTextDefinition(deniedWorkspace)
      const before = deniedWorkspace.read('file.txt')
      await expect(denied.execute(input, undefined as unknown as ToolRunContext)).rejects.toThrow()
      expect(deniedWorkspace.read('file.txt')).toBe(before)
      deniedWorkspace.dispose()
    }

    const overlappingWorkspace = createMutableWorkspace('aaa')
    const overlapping = createFixtureReplaceTextDefinition(overlappingWorkspace)
    await expect(overlapping.execute({
      path: 'file.txt', search: 'aa', replacement: 'x',
    }, undefined as unknown as ToolRunContext)).rejects.toThrow('multiple occurrences')
    expect(overlappingWorkspace.read('file.txt')).toBe('aaa')
    overlappingWorkspace.dispose()

    for (const search of ['missing', 'one']) {
      const deniedWorkspace = createMutableWorkspace()
      const denied = createFixtureReplaceTextDefinition(deniedWorkspace)
      const before = deniedWorkspace.read('file.txt')
      await expect(denied.execute({ path: 'file.txt', search, replacement: 'x' }, undefined as unknown as ToolRunContext)).rejects.toThrow()
      expect(deniedWorkspace.read('file.txt')).toBe(before)
      deniedWorkspace.dispose()
    }
  })

  it('uses a closed schema and a separate trusted coding provider identity', () => {
    const workspace = createMutableWorkspace()
    const definition = createFixtureReplaceTextDefinition(workspace)
    expect(definition.parameters).toMatchObject({ type: 'object', additionalProperties: false })
    expect(definition.output?.schema).toMatchObject({ type: 'object', additionalProperties: false })
    expect(CODING_REFERENCE_PROVIDER_IDENTITY).not.toBe(referenceProviderIdentity)
    workspace.dispose()
  })
})

describe('L1 coding reference evaluation', () => {
  it('runs alternating baseline/candidate arms with protected grading and fresh cleanup', async () => {
    const compiled = await createCompiledG3Candidate()
    const evidence = await runCodingReferenceEvaluation(compiled.candidate)
    expect(evidence.report.integrity).toEqual({ status: 'valid', reasons: [] })
    expect(evidence.report.decision.status).toBe('eligible')
    expect(evidence.report.runs.map(run => `${run.repetition}:${run.arm}`)).toEqual([
      '0:baseline', '0:candidate', '1:candidate', '1:baseline',
    ])
    expect(new Set(evidence.report.runs.map(run => run.workspaceInstanceId)).size).toBe(4)
    for (const run of evidence.report.runs) {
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
  })

  it('rejects the non-cataloged edit primitive in candidate validation', async () => {
    const compiled = await createCompiledG3Candidate()
    const trajectories = G2_CONSENTED_CORPUS.map(item => createTrajectory(item.sessionId, item.events, G2_CORPUS_SOURCE))
    const patterns = mineSequentialPatterns(trajectories, {
      minLength: 2, maxLength: 2, minOccurrences: 2, minDistinctSessions: 2,
      excludedTools: ['run_code'], minerVersion: PATTERN_MINER_VERSION,
    })
    const runtime = createReferencePrimitiveRuntime()
    const invalid = {
      ...compiled.candidate.spec,
      steps: compiled.candidate.spec.steps.map(step => ({ ...step, primitive: 'fixture_replace_text' })),
    }
    expect(() => validateCompositeSpec(invalid, {
      catalog: createG2ReferenceCatalog(),
      patterns,
      trajectories,
      resolvePrimitive: toolName => {
        const definition = runtime.definitions.get(toolName)
        return definition === undefined ? undefined : { definition, providerIdentity: referenceProviderIdentity }
      },
      candidateNameExists: toolName => runtime.definitions.has(toolName),
    })).toThrow(CompositeValidationError)
  })

  it('protected grader rejects wrong metadata and actor result', async () => {
    const compiled = await createCompiledG3Candidate()
    const profile = createCodingReferenceEvaluationProfile(compiled.candidate)
    const workspace = createWorkspaceInstance(profile.workspace, { runKey: 'grader-test', ordinal: 0 })
    const reference = profile.capsule.graders[0]
    if (reference === undefined) throw new Error('coding capsule grader is missing')
    const grade = (result: JsonValue | null) => profile.graders.grade(reference, {
      capsule: profile.capsule,
      result,
      workspace,
    })
    await expect(grade({ path: 'src/reference-metadata.ts', lineCount: 3 })).resolves.toMatchObject({ passed: false })
    expect(workspace.read('src/reference-metadata.ts')).toBe('export const SOURCE_LINE_COUNT = 0')
    workspace.write('src/reference-metadata.ts', 'export const SOURCE_LINE_COUNT = 3')
    await expect(grade({ path: 'src/reference-metadata.ts', lineCount: 99 })).resolves.toMatchObject({ passed: false })
    await expect(grade({ path: 'src/reference-metadata.ts', lineCount: 3, selfJudged: true })).resolves.toMatchObject({ passed: false })
    await expect(grade({ path: 'src/reference-metadata.ts', lineCount: 3 })).resolves.toMatchObject({ passed: true })
    workspace.dispose()
  })
})
