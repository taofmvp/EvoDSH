import { materializeJson, sha256Hex } from '../core/json.js'

export const NORMALIZER_VERSION = 'dsh-rc6-v1'

export type InvocationKind = 'native' | 'code-dispatch'
export type InvocationOutcome = 'success' | 'error'

export interface NormalizedInvocation {
  readonly sessionId: string
  readonly turn?: number
  readonly step?: number
  readonly callId: string
  readonly rootCallId?: string
  readonly parentCallId?: string
  readonly toolName: string
  readonly kind: InvocationKind
  readonly sourceStartSeq: number
  readonly sourceEndSeq: number
  readonly argumentsDigest: string
  readonly arguments?: unknown
  readonly outcome: InvocationOutcome
  readonly error?: string
  readonly durationMs?: number
  readonly usableForOrdering: boolean
}

export type DiagnosticCode = 'orphan' | 'duplicate' | 'malformed' | 'invalid-json' | 'overlap'

export interface NormalizerDiagnostic {
  readonly code: DiagnosticCode
  readonly seq?: number
  readonly callId?: string
  readonly message: string
}

export interface NormalizedSession {
  readonly sessionId: string
  readonly normalizerVersion: typeof NORMALIZER_VERSION
  readonly invocations: readonly NormalizedInvocation[]
  readonly diagnostics: readonly NormalizerDiagnostic[]
}

export interface NormalizeOptions {
  preserveArguments?: boolean
}

interface EventEnvelope {
  type: string
  seq: number
  time: number
  data: Record<string, unknown>
}

interface InvocationStart {
  kind: InvocationKind
  callId: string
  toolName: string
  arguments: unknown
  seq: number
  time: number
  turn?: number
  step?: number
  rootCallId?: string
  parentCallId?: string
}

interface MutableInvocation extends Omit<NormalizedInvocation, 'usableForOrdering'> {
  usableForOrdering: boolean
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const nonEmptyString = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length > 0 ? value : undefined

const finiteNumber = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined

const nonNegativeInteger = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined

function parseArguments(value: unknown): { value?: unknown; canonical?: string; invalid: boolean } {
  try {
    const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value
    const materialized = materializeJson(parsed)
    return { value: materialized.value, canonical: materialized.canonical, invalid: false }
  } catch {
    return { invalid: true }
  }
}

function readEnvelope(value: unknown): EventEnvelope | undefined {
  if (!isRecord(value)) return undefined
  const type = nonEmptyString(value.type)
  const seq = nonNegativeInteger(value.seq)
  const time = finiteNumber(value.time)
  if (type === undefined || seq === undefined || time === undefined || !isRecord(value.data)) {
    return undefined
  }
  return { type, seq, time, data: value.data }
}

function nativeResultCallId(data: Record<string, unknown>): string | undefined {
  if (!isRecord(data.message) || !isRecord(data.message.source)) return undefined
  if (data.message.source.kind !== 'tool') return undefined
  return nonEmptyString(data.message.source.callId)
}

function nativeResultIsError(data: Record<string, unknown>, callId: string): boolean | undefined {
  if (!isRecord(data.message) || !Array.isArray(data.message.content) || data.message.content.length !== 1) {
    return undefined
  }
  const block = data.message.content[0]
  if (!isRecord(block) || block.type !== 'tool-result' || block.toolCallId !== callId) return undefined
  if (block.isError !== undefined && typeof block.isError !== 'boolean') return undefined
  return block.isError === true
}

function nativeErrorLabel(data: Record<string, unknown>): string {
  if (!isRecord(data.error)) return 'tool result reported failure'
  const name = nonEmptyString(data.error.name)
  const code = nonEmptyString(data.error.code)
  if (name !== undefined && code !== undefined) return `${name} (${code})`
  return name ?? code ?? 'tool result reported failure'
}

function startKey(kind: InvocationKind, callId: string): string {
  return `${kind}:${callId}`
}

function sameCodeDispatch(start: InvocationStart, data: Record<string, unknown>): boolean {
  const parsed = parseArguments(data.arguments)
  const original = parseArguments(start.arguments)
  return nonEmptyString(data.rootCallId) === start.rootCallId
    && nonEmptyString(data.parentCallId) === start.parentCallId
    && nonEmptyString(data.name) === start.toolName
    && !parsed.invalid
    && !original.invalid
    && parsed.canonical === original.canonical
}

/**
 * Normalize an untrusted detached DSH rc.6 session log.
 *
 * The session id comes from `SessionLogSnapshot.session.id`; DSH events do not
 * duplicate it. Arguments are represented by a digest unless explicitly kept.
 */
export function normalizeSessionEvents(
  sessionId: string,
  events: unknown,
  options: NormalizeOptions = {},
): NormalizedSession {
  const diagnostics: NormalizerDiagnostic[] = []
  const invocations: MutableInvocation[] = []
  const result = (): NormalizedSession => Object.freeze({
    sessionId,
    normalizerVersion: NORMALIZER_VERSION,
    invocations: Object.freeze(invocations.map(invocation => Object.freeze(invocation))),
    diagnostics: Object.freeze(diagnostics.map(diagnostic => Object.freeze(diagnostic))),
  })

  if (sessionId.length === 0) {
    diagnostics.push({ code: 'malformed', message: 'session id must be non-empty' })
    return result()
  }
  if (!Array.isArray(events)) {
    diagnostics.push({ code: 'malformed', message: 'events must be an array' })
    return result()
  }

  const starts = new Map<string, InvocationStart>()
  const ended = new Set<string>()
  let previousTargetSeq = -1

  for (const raw of events) {
    const event = readEnvelope(raw)
    if (event === undefined) {
      diagnostics.push({ code: 'malformed', message: 'event must contain type, seq, time, and object data' })
      continue
    }

    const isTarget = event.type === 'tool/call'
      || event.type === 'tool/result'
      || event.type === 'tool/code-dispatch-start'
      || event.type === 'tool/code-dispatch'
    if (!isTarget) {
      if (event.type.startsWith('tool/')) {
        diagnostics.push({ code: 'malformed', seq: event.seq, message: `unsupported tool event type: ${event.type}` })
      }
      continue
    }
    if (event.seq <= previousTargetSeq) {
      diagnostics.push({ code: 'malformed', seq: event.seq, message: 'target events must be in strictly increasing seq order' })
      continue
    }
    previousTargetSeq = event.seq

    const kind: InvocationKind = event.type.startsWith('tool/code-dispatch') ? 'code-dispatch' : 'native'
    const isStart = event.type === 'tool/call' || event.type === 'tool/code-dispatch-start'
    const callId = kind === 'native'
      ? (isStart ? nonEmptyString(event.data.callId) : nativeResultCallId(event.data))
      : nonEmptyString(event.data.subCallId)

    if (callId === undefined) {
      diagnostics.push({ code: 'malformed', seq: event.seq, message: 'missing or invalid call id' })
      continue
    }
    const key = startKey(kind, callId)

    if (isStart) {
      if (starts.has(key) || ended.has(key)) {
        diagnostics.push({ code: 'duplicate', seq: event.seq, callId, message: 'duplicate invocation start' })
        continue
      }
      const toolName = nonEmptyString(event.data.name)
      const turn = kind === 'native' ? nonNegativeInteger(event.data.turn) : undefined
      const step = kind === 'native' ? nonNegativeInteger(event.data.step) : undefined
      const rootCallId = kind === 'code-dispatch' ? nonEmptyString(event.data.rootCallId) : undefined
      const parentCallId = kind === 'code-dispatch' ? nonEmptyString(event.data.parentCallId) : undefined
      if (toolName === undefined
        || event.data.arguments === undefined
        || (kind === 'native' && (turn === undefined || step === undefined))
        || (kind === 'code-dispatch' && (rootCallId === undefined || parentCallId === undefined))) {
        diagnostics.push({ code: 'malformed', seq: event.seq, callId, message: 'invocation start is missing required DSH fields' })
        continue
      }
      starts.set(key, {
        kind,
        callId,
        toolName,
        arguments: event.data.arguments,
        seq: event.seq,
        time: event.time,
        ...(turn === undefined ? {} : { turn }),
        ...(step === undefined ? {} : { step }),
        ...(rootCallId === undefined ? {} : { rootCallId }),
        ...(parentCallId === undefined ? {} : { parentCallId }),
      })
      continue
    }

    const start = starts.get(key)
    if (start === undefined) {
      diagnostics.push({
        code: ended.has(key) ? 'duplicate' : 'orphan',
        seq: event.seq,
        callId,
        message: ended.has(key) ? 'duplicate invocation result' : 'result without a matching start',
      })
      continue
    }
    starts.delete(key)
    ended.add(key)

    let isError: boolean | undefined
    if (kind === 'native') {
      const turn = nonNegativeInteger(event.data.turn)
      const step = nonNegativeInteger(event.data.step)
      isError = nativeResultIsError(event.data, callId)
      if (turn !== start.turn || step !== start.step || isError === undefined) {
        diagnostics.push({ code: 'malformed', seq: event.seq, callId, message: 'native result does not match its start' })
        continue
      }
    } else {
      isError = typeof event.data.isError === 'boolean' ? event.data.isError : undefined
      if (isError === undefined || !sameCodeDispatch(start, event.data)) {
        diagnostics.push({ code: 'malformed', seq: event.seq, callId, message: 'Code Mode result does not match its start' })
        continue
      }
    }

    const parsed = parseArguments(start.arguments)
    if (parsed.invalid || parsed.canonical === undefined) {
      diagnostics.push({ code: 'invalid-json', seq: start.seq, callId, message: 'arguments are not valid lossless JSON' })
      continue
    }
    const durationMs = event.time - start.time
    if (durationMs < 0) {
      diagnostics.push({ code: 'malformed', seq: event.seq, callId, message: 'result time precedes start time' })
      continue
    }

    invocations.push({
      sessionId,
      ...(start.turn === undefined ? {} : { turn: start.turn }),
      ...(start.step === undefined ? {} : { step: start.step }),
      callId,
      ...(start.rootCallId === undefined ? {} : { rootCallId: start.rootCallId }),
      ...(start.parentCallId === undefined ? {} : { parentCallId: start.parentCallId }),
      toolName: start.toolName,
      kind,
      sourceStartSeq: start.seq,
      sourceEndSeq: event.seq,
      argumentsDigest: sha256Hex(parsed.canonical),
      ...(options.preserveArguments === true ? { arguments: parsed.value } : {}),
      outcome: isError ? 'error' : 'success',
      ...(isError ? { error: kind === 'native' ? nativeErrorLabel(event.data) : 'Code Mode dispatch reported failure' } : {}),
      durationMs,
      usableForOrdering: true,
    })
  }

  for (const start of starts.values()) {
    diagnostics.push({ code: 'orphan', seq: start.seq, callId: start.callId, message: 'start without a matching result' })
  }

  const codeModeParents = new Set(
    invocations
      .filter(invocation => invocation.kind === 'code-dispatch')
      .map(invocation => invocation.parentCallId)
      .filter((value): value is string => value !== undefined),
  )
  const normalized = invocations
    .filter(invocation => !(invocation.kind === 'native'
      && invocation.toolName === 'run_code'
      && codeModeParents.has(invocation.callId)))
    .sort((left, right) => left.sourceStartSeq - right.sourceStartSeq)

  invocations.splice(0, invocations.length, ...normalized)
  for (let leftIndex = 0; leftIndex < invocations.length; leftIndex += 1) {
    const left = invocations[leftIndex]
    if (left === undefined) continue
    for (let rightIndex = leftIndex + 1; rightIndex < invocations.length; rightIndex += 1) {
      const right = invocations[rightIndex]
      if (right === undefined || right.sourceStartSeq >= left.sourceEndSeq) break
      left.usableForOrdering = false
      right.usableForOrdering = false
      diagnostics.push({
        code: 'overlap',
        seq: right.sourceStartSeq,
        callId: right.callId,
        message: 'overlapping invocations are not sequential mining evidence',
      })
    }
  }

  return result()
}

export const normalizeSession = normalizeSessionEvents
