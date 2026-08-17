import { CallId } from '@deepseek-ai/dsh-llm'
import { Session, SessionId } from '@deepseek-ai/dsh-session'
import type { ObjectJsonSchema } from '@deepseek-ai/dsh-tools'
import { describe, expect, it } from 'vitest'
import { G2_CONSENTED_CORPUS, G2_CORPUS_SOURCE } from '../fixtures/sessions/g2-consented-corpus.js'
import { compileCandidate } from '../src/composite/compiler.js'
import { proposeCompositeFromPattern } from '../src/composite/proposer.js'
import { createG2ReferenceCatalog } from '../src/composite/reference-profile.js'
import { validateCompositeSpec } from '../src/composite/validator.js'
import { PATTERN_MINER_VERSION, mineSequentialPatterns } from '../src/observer/pattern-miner.js'
import { createTrajectory } from '../src/observer/trajectory.js'
import { referenceProviderIdentity, registerReferencePrimitives, setupToolRuntime } from './g2-testkit.js'

const candidateInputSchema = {
  type: 'object',
  additionalProperties: false,
  properties: { path: { type: 'string' } },
  required: ['path'],
} satisfies ObjectJsonSchema

describe('G2 observer-to-candidate vertical slice', () => {
  it('mines consented cross-session evidence and executes a disposable immutable candidate', async () => {
    for (const item of G2_CONSENTED_CORPUS) {
      expect(() => Session.create(SessionId(item.sessionId), item.events)).not.toThrow()
    }
    const trajectories = G2_CONSENTED_CORPUS.map(item =>
      createTrajectory(item.sessionId, item.events, G2_CORPUS_SOURCE))
    const patterns = mineSequentialPatterns(trajectories, {
      minLength: 2,
      maxLength: 2,
      minOccurrences: 2,
      minDistinctSessions: 2,
      excludedTools: ['run_code'],
      minerVersion: PATTERN_MINER_VERSION,
    })
    expect(patterns).toHaveLength(1)
    const pattern = patterns[0]
    expect(pattern).toMatchObject({
      tools: ['fixture_read_text', 'fixture_count_lines'],
      occurrenceCount: 2,
      distinctSessionCount: 2,
    })
    expect(pattern?.occurrences.map(occurrence => ({
      sessionId: occurrence.sessionId,
      sourceStartSeq: occurrence.sourceStartSeq,
      sourceEndSeq: occurrence.sourceEndSeq,
    })).sort((left, right) => left.sessionId.localeCompare(right.sessionId))).toEqual([
      { sessionId: 'g2-consented-session-a', sourceStartSeq: 2, sourceEndSeq: 5 },
      { sessionId: 'g2-consented-session-b', sourceStartSeq: 2, sourceEndSeq: 5 },
    ])
    if (pattern === undefined) throw new Error('expected G2 pattern')

    const proposal = proposeCompositeFromPattern(pattern, {
      proposerId: 'g2-reference-proposer-v1',
      tool: {
        name: 'evodsh_read_and_count',
        description: 'Read a consented fixture path and count its lines.',
        inputSchema: candidateInputSchema,
      },
      steps: [
        {
          id: 'read_text',
          arguments: {
            kind: 'object',
            fields: { path: { kind: 'input', pointer: '/path' } },
          },
        },
        {
          id: 'count_lines',
          arguments: {
            kind: 'object',
            fields: { content: { kind: 'step-output', stepId: 'read_text', pointer: '/content' } },
          },
        },
      ],
    })
    expect(JSON.parse(JSON.stringify(proposal))).toEqual(proposal)

    const ctx = await setupToolRuntime()
    const primitiveState = registerReferencePrimitives(ctx, undefined, true)
    const catalog = createG2ReferenceCatalog()
    const validated = validateCompositeSpec(proposal, {
      catalog,
      patterns,
      trajectories,
      resolvePrimitive: toolName => {
        const definition = ctx.tools.get(toolName)
        return definition === undefined ? undefined : { definition, providerIdentity: referenceProviderIdentity }
      },
      candidateNameExists: toolName => ctx.tools.get(toolName) !== undefined,
    })
    const candidate = compileCandidate(validated)
    expect(candidate.capabilities).toEqual(['filesystem.read', 'pure.compute'])
    expect(Object.isFrozen(candidate)).toBe(true)
    expect(Object.isFrozen(candidate.plugin)).toBe(true)
    expect(Object.isFrozen(candidate.spec)).toBe(true)

    const phases: string[] = []
    ctx.on('tools/pre-execute', async (exec, next) => {
      phases.push(exec.name)
      return next()
    })
    const fiber = await ctx.plugin(candidate.plugin)
    expect(ctx.tools.get('evodsh_read_and_count')).toBeDefined()

    const result = await ctx.tools.execute({
      callId: CallId('g2-candidate-call'),
      name: 'evodsh_read_and_count',
      arguments: { path: 'docs/alpha.txt' },
      signal: new AbortController().signal,
    })
    expect(result).toMatchObject({
      isError: false,
      concludesTurn: true,
      additionalContexts: [{
        content: [{ type: 'text', text: 'G2 nested context' }],
        source: { kind: 'plugin', plugin: 'g2-reference-primitives' },
      }],
      value: {
        steps: [
          {
            id: 'read_text',
            primitive: 'fixture_read_text',
            value: { path: 'docs/alpha.txt', content: 'alpha\nbeta' },
          },
          {
            id: 'count_lines',
            primitive: 'fixture_count_lines',
            value: { lineCount: 2 },
          },
        ],
        concludedTurn: true,
      },
    })
    expect(phases).toEqual(['evodsh_read_and_count', 'fixture_read_text', 'fixture_count_lines'])
    expect(primitiveState).toMatchObject({ readExecutions: 1, countExecutions: 1 })

    const denied = await ctx.tools.execute({
      callId: CallId('g2-policy-denied'),
      name: 'evodsh_read_and_count',
      arguments: { path: '../private.txt' },
      signal: new AbortController().signal,
    })
    expect(denied.isError).toBe(true)
    expect(denied.error?.message).toContain('argument policy denied')
    expect(primitiveState).toMatchObject({ readExecutions: 1, countExecutions: 1 })

    const failed = await ctx.tools.execute({
      callId: CallId('g2-primitive-failed'),
      name: 'evodsh_read_and_count',
      arguments: { path: 'docs/missing.txt' },
      signal: new AbortController().signal,
    })
    expect(failed.isError).toBe(true)
    expect(failed.error?.message).toContain('fixture path not found')
    expect(primitiveState).toMatchObject({ readExecutions: 2, countExecutions: 1 })

    await fiber.dispose()
    expect(ctx.tools.get('evodsh_read_and_count')).toBeUndefined()
    expect(ctx.tools.get('fixture_read_text')).toBeDefined()
  })
})
