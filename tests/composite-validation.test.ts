import type { Context } from '@deepseek-ai/cordis'
import type { ObjectJsonSchema, ToolDefinition } from '@deepseek-ai/dsh-tools'
import { describe, expect, it } from 'vitest'
import { G2_CONSENTED_CORPUS, G2_CORPUS_SOURCE } from '../fixtures/sessions/g2-consented-corpus.js'
import { PrimitiveCatalog } from '../src/composite/catalog.js'
import { compileCandidate } from '../src/composite/compiler.js'
import { proposeCompositeFromPattern } from '../src/composite/proposer.js'
import {
  closedObjectPolicy,
  createG2ReferenceCatalog,
  workspaceRelativeReadPolicy,
} from '../src/composite/reference-profile.js'
import {
  CompositeValidationError,
  validateCompositeSpec,
  type CompositeValidationContext,
} from '../src/composite/validator.js'
import type { CompositeToolSpec } from '../src/composite/types.js'
import { PATTERN_MINER_VERSION, mineSequentialPatterns, type SequentialPattern } from '../src/observer/pattern-miner.js'
import { createTrajectory, DSH_RUNTIME_IDENTITY, type Trajectory } from '../src/observer/trajectory.js'
import { referenceProviderIdentity, registerReferencePrimitives, setupToolRuntime } from './g2-testkit.js'

const inputSchema = {
  type: 'object',
  additionalProperties: false,
  properties: { path: { type: 'string' } },
  required: ['path'],
} satisfies ObjectJsonSchema

interface ValidationFixture {
  readonly ctx: Context
  readonly trajectories: readonly Trajectory[]
  readonly pattern: SequentialPattern
  readonly proposal: CompositeToolSpec
  readonly context: CompositeValidationContext
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

async function validationFixture(): Promise<ValidationFixture> {
  const ctx = await setupToolRuntime()
  registerReferencePrimitives(ctx)
  const trajectories = G2_CONSENTED_CORPUS.map(item => createTrajectory(item.sessionId, item.events, G2_CORPUS_SOURCE))
  const patterns = mineSequentialPatterns(trajectories, {
    minLength: 2,
    maxLength: 2,
    minOccurrences: 2,
    minDistinctSessions: 2,
    excludedTools: [],
    minerVersion: PATTERN_MINER_VERSION,
  })
  const pattern = patterns[0]
  if (pattern === undefined) throw new Error('expected reference pattern')
  const proposal = proposeCompositeFromPattern(pattern, {
    proposerId: 'g2-reference-proposer-v1',
    tool: { name: 'evodsh_read_and_count', description: 'Read and count.', inputSchema },
    steps: [
      { id: 'read_text', arguments: { kind: 'object', fields: { path: { kind: 'input', pointer: '/path' } } } },
      {
        id: 'count_lines',
        arguments: {
          kind: 'object',
          fields: { content: { kind: 'step-output', stepId: 'read_text', pointer: '/content' } },
        },
      },
    ],
  })
  const context: CompositeValidationContext = {
    catalog: createG2ReferenceCatalog(),
    patterns,
    trajectories,
    resolvePrimitive: toolName => {
      const definition = ctx.tools.get(toolName)
      return definition === undefined ? undefined : { definition, providerIdentity: referenceProviderIdentity }
    },
    candidateNameExists: toolName => ctx.tools.get(toolName) !== undefined,
  }
  return { ctx, trajectories, pattern, proposal, context }
}

function expectViolation(run: () => unknown, text: string): void {
  try {
    run()
    throw new Error('expected validation to fail')
  } catch (error) {
    expect(error).toBeInstanceOf(CompositeValidationError)
    expect((error as CompositeValidationError).violations.join('\n')).toContain(text)
  }
}

describe('G2 composite validation boundary', () => {
  it('rejects unknown capabilities before a catalog can become trusted', () => {
    const reference = createG2ReferenceCatalog()
    expect(() => new PrimitiveCatalog({
      version: 'unknown-capability-v1',
      dshIdentity: DSH_RUNTIME_IDENTITY,
      knownCapabilities: ['filesystem.read', 'pure.compute'],
      policies: [workspaceRelativeReadPolicy, closedObjectPolicy],
      entries: reference.entries.map((entry, index) => ({
        ...entry,
        capabilities: index === 0 ? ['filesystem.escape'] : entry.capabilities,
      })),
    })).toThrow(/unknown capability/u)
  })

  it('rejects constant path escapes, forward references, expressions, and dynamic tools', async () => {
    const fixture = await validationFixture()

    for (const path of ['../private.txt', '/etc/passwd', 'a//b', 'a/./b', 'a/../b', 'C:/secret', 'a\\b', 'a\0b']) {
      const unsafePath = clone(fixture.proposal) as unknown as Record<string, any>
      unsafePath.steps[0].arguments = {
        kind: 'object',
        fields: { path: { kind: 'literal', value: path } },
      }
      expectViolation(() => validateCompositeSpec(unsafePath, fixture.context), 'argument policy denied constant arguments')
    }

    const forwardReference = clone(fixture.proposal) as unknown as Record<string, any>
    forwardReference.steps[0].arguments = {
      kind: 'object',
      fields: { path: { kind: 'step-output', stepId: 'count_lines', pointer: '/lineCount' } },
    }
    expectViolation(() => validateCompositeSpec(forwardReference, fixture.context), 'unavailable or later step')

    const expression = clone(fixture.proposal) as unknown as Record<string, any>
    expression.steps[0].arguments = { kind: 'expression', source: 'process.env.SECRET' }
    expectViolation(() => validateCompositeSpec(expression, fixture.context), 'kind is not allowed')

    const dynamicTool = clone(fixture.proposal) as unknown as Record<string, any>
    dynamicTool.steps[0].primitive = { kind: 'input', pointer: '/tool' }
    expectViolation(() => validateCompositeSpec(dynamicTool, fixture.context), 'primitive is invalid')

    const unsupportedVersion = clone(fixture.proposal) as unknown as Record<string, any>
    unsupportedVersion.schemaVersion = 2
    expectViolation(() => validateCompositeSpec(unsupportedVersion, fixture.context), 'schemaVersion must be 1')

    const loop = clone(fixture.proposal) as unknown as Record<string, any>
    loop.loop = { kind: 'while', condition: true }
    expectViolation(() => validateCompositeSpec(loop, fixture.context), 'spec root has unknown or missing fields')
  })

  it('rejects unknown/candidate primitives and schema/provider drift', async () => {
    const fixture = await validationFixture()
    const unknown = clone(fixture.proposal) as unknown as Record<string, any>
    unknown.steps[0].primitive = 'unknown_read'
    expectViolation(() => validateCompositeSpec(unknown, fixture.context), 'uses unknown primitive')

    const candidateCatalog = new PrimitiveCatalog({
      version: 'candidate-entry-v1',
      dshIdentity: DSH_RUNTIME_IDENTITY,
      knownCapabilities: ['filesystem.read', 'pure.compute'],
      policies: [workspaceRelativeReadPolicy, closedObjectPolicy],
      entries: fixture.context.catalog.entries.map((entry, index) => ({
        ...entry,
        kind: index === 1 ? 'candidate' : entry.kind,
      })),
    })
    expectViolation(() => validateCompositeSpec(fixture.proposal, { ...fixture.context, catalog: candidateCatalog }), 'forbidden for L1')

    const driftedDefinition = {
      ...fixture.ctx.tools.get('fixture_read_text'),
      parameters: {
        ...fixture.ctx.tools.get('fixture_read_text')?.parameters,
        properties: { path: { type: 'string' }, unexpected: { type: 'string' } },
      },
    } as ToolDefinition
    expectViolation(() => validateCompositeSpec(fixture.proposal, {
      ...fixture.context,
      resolvePrimitive: toolName => toolName === 'fixture_read_text'
        ? { definition: driftedDefinition, providerIdentity: referenceProviderIdentity }
        : fixture.context.resolvePrimitive(toolName),
    }), 'catalog/schema drift detected')

    expectViolation(() => validateCompositeSpec(fixture.proposal, {
      ...fixture.context,
      resolvePrimitive: toolName => {
        const binding = fixture.context.resolvePrimitive(toolName)
        return binding === undefined ? undefined : { ...binding, providerIdentity: 'unreviewed-provider-v1' }
      },
    }), 'provider identity drifted')
  })

  it('binds candidate identity to the structured spec and catalog identity', async () => {
    const fixture = await validationFixture()
    const first = compileCandidate(validateCompositeSpec(fixture.proposal, fixture.context))

    const changedProposal = clone(fixture.proposal) as unknown as Record<string, any>
    changedProposal.tool.name = 'evodsh_read_and_count_v2'
    const changedSpec = compileCandidate(validateCompositeSpec(changedProposal, fixture.context))
    expect(changedSpec.candidateId).not.toBe(first.candidateId)

    const changedCatalog = new PrimitiveCatalog({
      version: 'g2-reference-v2',
      dshIdentity: DSH_RUNTIME_IDENTITY,
      knownCapabilities: ['filesystem.read', 'pure.compute'],
      policies: [workspaceRelativeReadPolicy, closedObjectPolicy],
      entries: fixture.context.catalog.entries,
    })
    const changedCatalogCandidate = compileCandidate(validateCompositeSpec(fixture.proposal, {
      ...fixture.context,
      catalog: changedCatalog,
    }))
    expect(changedCatalogCandidate.catalogId).not.toBe(first.catalogId)
    expect(changedCatalogCandidate.candidateId).not.toBe(first.candidateId)
  })

  it('does not let callers forge validator-owned compiler input', () => {
    expect(() => compileCandidate({} as never)).toThrow(/validator-owned input/u)
  })

  it('fails candidate loading when a registration collision appears after validation', async () => {
    const fixture = await validationFixture()
    const candidate = compileCandidate(validateCompositeSpec(fixture.proposal, fixture.context))
    const existing = fixture.ctx.tools.get('fixture_count_lines')
    if (existing === undefined) throw new Error('expected fixture definition')
    fixture.ctx.tools.register({ ...existing, name: candidate.spec.tool.name })

    await expect(fixture.ctx.plugin(candidate.plugin)).rejects.toThrow()
    expect(fixture.ctx.tools.get(candidate.spec.tool.name)).toBeDefined()
  })
})
