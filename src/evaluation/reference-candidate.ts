import type { ObjectJsonSchema } from '@deepseek-ai/dsh-tools'
import { G2_CONSENTED_CORPUS, G2_CORPUS_SOURCE } from '../../fixtures/sessions/g2-consented-corpus.js'
import { compileCandidate, type CompiledCandidate } from '../composite/compiler.js'
import { proposeCompositeFromPattern } from '../composite/proposer.js'
import { createG2ReferenceCatalog } from '../composite/reference-profile.js'
import { createReferencePrimitiveRuntime, referenceProviderIdentity } from '../composite/reference-runtime.js'
import { validateCompositeSpec } from '../composite/validator.js'
import { PATTERN_MINER_VERSION, mineSequentialPatterns } from '../observer/pattern-miner.js'
import { createTrajectory } from '../observer/trajectory.js'
import { createCandidateArtifactDescriptor, type CandidateArtifactDescriptor } from './artifacts.js'

const inputSchema = {
  type: 'object',
  additionalProperties: false,
  properties: { path: { type: 'string' } },
  required: ['path'],
} satisfies ObjectJsonSchema

/** Reconstruct the immutable G3 reference candidate without importing test helpers. */
export function createCompiledG3Candidate(): {
  readonly candidate: CompiledCandidate
  readonly descriptor: CandidateArtifactDescriptor
} {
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
  const runtime = createReferencePrimitiveRuntime()
  const catalog = createG2ReferenceCatalog()
  const validated = validateCompositeSpec(proposal, {
    catalog,
    patterns,
    trajectories,
    resolvePrimitive: toolName => {
      const definition = runtime.definitions.get(toolName)
      return definition === undefined ? undefined : { definition, providerIdentity: referenceProviderIdentity }
    },
    candidateNameExists: toolName => runtime.definitions.has(toolName),
  })
  const candidate = compileCandidate(validated)
  return Object.freeze({ candidate, descriptor: createCandidateArtifactDescriptor(candidate) })
}
