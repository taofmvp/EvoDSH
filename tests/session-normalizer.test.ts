import { CallId, createToolResultMessage } from '@deepseek-ai/dsh-llm'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { describe, expect, it } from 'vitest'
import { NORMALIZER_VERSION, normalizeSessionEvents } from '../src/dsh/session-normalizer.js'

const nativePair = (
  callId: string,
  args: string,
  startSeq = 0,
  resultSeq = 1,
): [SessionEvent<'tool/call'>, SessionEvent<'tool/result'>] => {
  const brandedCallId = CallId(callId)
  return [
    {
      type: 'tool/call',
      seq: startSeq,
      time: 100,
      data: { turn: 1, step: 2, callId: brandedCallId, name: 'read_file', arguments: args },
    },
    {
      type: 'tool/result',
      seq: resultSeq,
      time: 125,
      data: {
        turn: 1,
        step: 2,
        message: createToolResultMessage({
          callId: brandedCallId,
          content: [{ type: 'text', text: 'private result' }],
          isError: false,
        }),
      },
      surfaceOp: 'append',
      sourceEventSeqs: [startSeq],
    },
  ]
}

const codePair = (
  subCallId: string,
  parentCallId: string,
  startSeq = 1,
  resultSeq = 2,
): [SessionEvent<'tool/code-dispatch-start'>, SessionEvent<'tool/code-dispatch'>] => {
  const shared = {
    rootCallId: CallId('root'),
    parentCallId: CallId(parentCallId),
    subCallId: CallId(subCallId),
    name: 'read_file',
    arguments: { path: 'a' },
  }
  return [
    { type: 'tool/code-dispatch-start', seq: startSeq, time: 110, data: shared },
    {
      type: 'tool/code-dispatch',
      seq: resultSeq,
      time: 120,
      data: { ...shared, isError: false, content: [{ type: 'text', text: 'private result' }] },
    },
  ]
}

describe('DSH rc.6 session normalizer', () => {
  it('pairs the real native event shape and ignores unrelated session events', () => {
    const events: SessionEvent[] = [
      { type: 'turn/start', seq: 0, time: 90, data: { turn: 1 } },
      ...nativePair('native-1', '{"path":"a"}', 1, 2),
      { type: 'turn/end', seq: 3, time: 130, data: { turn: 1, reason: { kind: 'completed' } } },
    ]
    const normalized = normalizeSessionEvents('session-1', events)

    expect(normalized).toMatchObject({ sessionId: 'session-1', normalizerVersion: NORMALIZER_VERSION })
    expect(normalized.invocations).toHaveLength(1)
    expect(normalized.invocations[0]).toMatchObject({
      sessionId: 'session-1',
      turn: 1,
      step: 2,
      callId: 'native-1',
      kind: 'native',
      toolName: 'read_file',
      outcome: 'success',
      sourceStartSeq: 1,
      sourceEndSeq: 2,
      durationMs: 25,
    })
    expect(normalized.invocations[0]?.arguments).toBeUndefined()
    expect(normalized.diagnostics).toEqual([])
  })

  it('uses subCallId for real Code Mode events and excludes only their outer run_code', () => {
    const outer = nativePair('outer', '{}', 0, 3)
    outer[0].data.name = 'run_code'
    const unrelated = nativePair('unrelated', '{}', 4, 5)
    unrelated[0].data.name = 'run_code'
    const normalized = normalizeSessionEvents('session-1', [
      outer[0],
      ...codePair('outer:code:1', 'outer'),
      outer[1],
      ...unrelated,
    ])

    expect(normalized.invocations.map(invocation => invocation.callId)).toEqual(['outer:code:1', 'unrelated'])
    expect(normalized.invocations[0]).toMatchObject({
      kind: 'code-dispatch',
      rootCallId: 'root',
      parentCallId: 'outer',
    })
    const equivalentNative = normalizeSessionEvents('session-2', nativePair('native', '{"path":"a"}'))
      .invocations[0]
    expect(normalized.invocations[0]).toMatchObject({
      toolName: equivalentNative?.toolName,
      argumentsDigest: equivalentNative?.argumentsDigest,
      outcome: equivalentNative?.outcome,
    })
  })

  it('canonicalizes arguments and preserves them only when explicitly requested', () => {
    const left = normalizeSessionEvents('s', nativePair('a', '{"b":2,"a":1}')).invocations[0]
    const right = normalizeSessionEvents('s', nativePair('b', '{"a":1,"b":2}')).invocations[0]

    expect(left?.argumentsDigest).toBe(right?.argumentsDigest)
    expect(left?.arguments).toBeUndefined()
    expect(normalizeSessionEvents('s', nativePair('c', '{"a":1}'), { preserveArguments: true })
      .invocations[0]?.arguments).toEqual({ a: 1 })

    const codeEvents = codePair('detached', 'parent')
    const sourceArguments = codeEvents[0].data.arguments as { path: string }
    const detached = normalizeSessionEvents('s', codeEvents, { preserveArguments: true })
    sourceArguments.path = 'changed-after-normalization'
    expect(detached.invocations[0]?.arguments).toEqual({ path: 'a' })
    expect(Object.isFrozen(detached)).toBe(true)
    expect(Object.isFrozen(detached.invocations)).toBe(true)
    expect(Object.isFrozen(detached.invocations[0]?.arguments)).toBe(true)
  })

  it('fails closed on orphan, duplicate, malformed, mismatched, and invalid argument evidence', () => {
    const orphan = nativePair('orphan', '{}', 0, 0)[1]
    const duplicateStart = nativePair('duplicate', '{}', 1, 4)[0]
    const invalid = nativePair('invalid', '{', 3, 5)
    const mismatched = codePair('sub', 'parent', 6, 7)
    mismatched[1].data.name = 'different_tool'
    const normalized = normalizeSessionEvents('s', [
      orphan,
      duplicateStart,
      { ...duplicateStart, seq: 2 },
      invalid[0],
      invalid[1],
      mismatched[0],
      mismatched[1],
      { type: 'tool/future-event', seq: 8, time: 200, data: {} },
    ])

    expect(normalized.invocations).toHaveLength(0)
    expect(normalized.diagnostics.map(diagnostic => diagnostic.code)).toEqual(expect.arrayContaining([
      'orphan',
      'duplicate',
      'invalid-json',
      'malformed',
    ]))
    expect(normalizeSessionEvents('s', [null]).diagnostics[0]?.code).toBe('malformed')
  })

  it('marks overlapping invocations unusable for sequential mining', () => {
    const first = nativePair('a', '{}', 0, 2)
    const second = nativePair('b', '{}', 1, 3)
    const normalized = normalizeSessionEvents('s', [first[0], second[0], first[1], second[1]])

    expect(normalized.invocations.every(invocation => !invocation.usableForOrdering)).toBe(true)
    expect(normalized.diagnostics.some(diagnostic => diagnostic.code === 'overlap')).toBe(true)
  })
})
