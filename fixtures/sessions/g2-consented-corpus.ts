import { CallId, MessageId } from '@deepseek-ai/dsh-llm'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { TrajectorySource } from '../../src/observer/trajectory.js'

export const G2_CORPUS_SOURCE = Object.freeze({
  kind: 'synthetic-consented',
  owner: 'EvoDSH maintainers',
  notice: 'Maintainer-authored deterministic G2 fixture; contains no copied user session content.',
}) satisfies TrajectorySource

function toolResult(
  seq: number,
  time: number,
  callId: string,
  messageId: string,
): SessionEvent<'tool/result'> {
  return {
    type: 'tool/result',
    seq,
    time,
    data: {
      turn: 1,
      step: 1,
      message: {
        id: MessageId(messageId),
        role: 'user',
        source: { kind: 'tool', callId: CallId(callId) },
        content: [{
          type: 'tool-result',
          toolCallId: CallId(callId),
          content: [{ type: 'text', text: 'synthetic result omitted' }],
        }],
      },
    },
    surfaceOp: 'append',
    sourceEventSeqs: [seq - 1],
  }
}

function session(sessionId: string, path: string): {
  readonly sessionId: string
  readonly events: readonly SessionEvent[]
} {
  const readCallId = `${sessionId}:read`
  const countCallId = `${sessionId}:count`
  return Object.freeze({
    sessionId,
    events: Object.freeze([
      {
        type: 'turn/start',
        seq: 0,
        time: 1_700_000_000_000,
        data: { turn: 1 },
      },
      {
        type: 'step/start',
        seq: 1,
        time: 1_700_000_000_001,
        data: { turn: 1, step: 1 },
      },
      {
        type: 'tool/call',
        seq: 2,
        time: 1_700_000_000_002,
        data: {
          turn: 1,
          step: 1,
          callId: CallId(readCallId),
          name: 'fixture_read_text',
          arguments: JSON.stringify({ path }),
        },
      },
      toolResult(3, 1_700_000_000_005, readCallId, `${sessionId}:read-result`),
      {
        type: 'tool/call',
        seq: 4,
        time: 1_700_000_000_006,
        data: {
          turn: 1,
          step: 1,
          callId: CallId(countCallId),
          name: 'fixture_count_lines',
          arguments: JSON.stringify({ content: 'synthetic content omitted' }),
        },
      },
      toolResult(5, 1_700_000_000_008, countCallId, `${sessionId}:count-result`),
      {
        type: 'step/end',
        seq: 6,
        time: 1_700_000_000_009,
        data: { turn: 1, step: 1 },
      },
      {
        type: 'turn/end',
        seq: 7,
        time: 1_700_000_000_010,
        data: { turn: 1, reason: { kind: 'completed' } },
      },
    ] satisfies SessionEvent[]),
  })
}

export const G2_CONSENTED_CORPUS = Object.freeze([
  session('g2-consented-session-a', 'docs/alpha.txt'),
  session('g2-consented-session-b', 'docs/beta.txt'),
])
