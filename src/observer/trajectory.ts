import type { NormalizedInvocation, NormalizerDiagnostic } from '../dsh/session-normalizer.js'
import { NORMALIZER_VERSION, normalizeSessionEvents } from '../dsh/session-normalizer.js'
import { jsonDigest, materializeJson } from '../core/json.js'

export const TRAJECTORY_VERSION = 'trajectory-v1'
export const DSH_RUNTIME_IDENTITY = 'dsh-package-family:0.1.0-rc.6'
export const DEFAULT_REDACTION_POLICY = 'arguments-digest-only-v1'

export interface TrajectorySource {
  readonly kind: 'synthetic-consented' | 'maintainer-owned' | 'explicitly-consented'
  readonly owner: string
  readonly notice: string
}

export interface Trajectory {
  readonly id: string
  readonly version: typeof TRAJECTORY_VERSION
  readonly sessionId: string
  readonly sourceDigest: string
  readonly source: TrajectorySource
  readonly dshIdentity: typeof DSH_RUNTIME_IDENTITY
  readonly normalizerVersion: typeof NORMALIZER_VERSION
  readonly redactionPolicyId: typeof DEFAULT_REDACTION_POLICY
  readonly invocations: readonly NormalizedInvocation[]
  readonly diagnostics: readonly NormalizerDiagnostic[]
  readonly normalizedDigest: string
}

export function createTrajectory(
  sessionId: string,
  events: unknown,
  source: TrajectorySource,
): Trajectory {
  const detachedSource = materializeJson(source).value as unknown as TrajectorySource
  const normalized = normalizeSessionEvents(sessionId, events)
  const sourceDigest = jsonDigest(events)
  const normalizedDigest = jsonDigest({
    sessionId,
    invocations: normalized.invocations,
    diagnostics: normalized.diagnostics,
  })
  const identityInputs = Object.freeze({
    version: TRAJECTORY_VERSION,
    sessionId,
    sourceDigest,
    source: detachedSource,
    dshIdentity: DSH_RUNTIME_IDENTITY,
    normalizerVersion: NORMALIZER_VERSION,
    redactionPolicyId: DEFAULT_REDACTION_POLICY,
    normalizedDigest,
  })

  return Object.freeze({
    id: jsonDigest(identityInputs),
    version: TRAJECTORY_VERSION,
    sessionId,
    sourceDigest,
    source: detachedSource,
    dshIdentity: DSH_RUNTIME_IDENTITY,
    normalizerVersion: NORMALIZER_VERSION,
    redactionPolicyId: DEFAULT_REDACTION_POLICY,
    normalizedDigest,
    invocations: normalized.invocations,
    diagnostics: normalized.diagnostics,
  })
}
