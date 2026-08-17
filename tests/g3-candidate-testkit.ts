import type { ObjectJsonSchema } from '@deepseek-ai/dsh-tools'
import { G2_CONSENTED_CORPUS, G2_CORPUS_SOURCE } from '../fixtures/sessions/g2-consented-corpus.js'
import { compileCandidate, type CompiledCandidate } from '../src/composite/compiler.js'
import { proposeCompositeFromPattern } from '../src/composite/proposer.js'
import { createG2ReferenceCatalog } from '../src/composite/reference-profile.js'
import { validateCompositeSpec } from '../src/composite/validator.js'
import { createCandidateArtifactDescriptor, type CandidateArtifactDescriptor } from '../src/evaluation/artifacts.js'
import { PATTERN_MINER_VERSION, mineSequentialPatterns } from '../src/observer/pattern-miner.js'
import { createTrajectory } from '../src/observer/trajectory.js'
import { referenceProviderIdentity, registerReferencePrimitives, setupToolRuntime } from './g2-testkit.js'

const inputSchema = {
  type: 'object',
  additionalProperties: false,
  properties: { path: { type: 'string' } },
  required: ['path'],
} satisfies ObjectJsonSchema

export async function createCompiledG3Candidate(): Promise<{
  readonly candidate: CompiledCandidate
  readonly descriptor: CandidateArtifactDescriptor
}> {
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
  const pattern = patterns[0]
  if (pattern === undefined) throw new Error('expected G3 source pattern')
  const proposal = proposeCompositeFromPattern(pattern, {
    proposerId: 'g3-reference-proposer-v1',
    tool: {
      name: 'evodsh_read_and_count',
      description: 'Read one fixture path and count its lines.',
      inputSchema,
    },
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
  const ctx = await setupToolRuntime()
  registerReferencePrimitives(ctx)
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
  return { candidate, descriptor: createCandidateArtifactDescriptor(candidate) }
}
