import type { ObjectJsonSchema } from '@deepseek-ai/dsh-tools'
import { materializeJson } from '../core/json.js'
import type { SequentialPattern } from '../observer/pattern-miner.js'
import type { ArgNode, CompositeToolSpec } from './types.js'

export const STRUCTURED_PROPOSER_VERSION = 'structured-proposer-v1'

export interface StructuredProposalDraft {
  readonly proposerId: string
  readonly tool: {
    readonly name: string
    readonly description: string
    readonly inputSchema: ObjectJsonSchema
  }
  readonly steps: readonly {
    readonly id: string
    readonly arguments: ArgNode
  }[]
}

export function proposeCompositeFromPattern(
  pattern: SequentialPattern,
  draft: StructuredProposalDraft,
): CompositeToolSpec {
  if (draft.steps.length !== pattern.tools.length) {
    throw new TypeError('proposal step count must equal the selected pattern length')
  }
  const sourceTrajectoryIds = [...new Set(pattern.occurrences.map(occurrence => occurrence.trajectoryId))].sort()
  const proposal = {
    schemaVersion: 1,
    tool: draft.tool,
    steps: draft.steps.map((step, index) => ({
      id: step.id,
      primitive: pattern.tools[index],
      arguments: step.arguments,
    })),
    provenance: {
      patternIds: [pattern.id],
      proposerId: draft.proposerId,
      sourceTrajectoryIds,
    },
  }
  return materializeJson(proposal).value as unknown as CompositeToolSpec
}
