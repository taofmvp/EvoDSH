import { jsonDigest, materializeJson, type JsonValue } from '../core/json.js'
import {
  createBaselineArtifact,
  assertCompilerOwnedCandidateDescriptor,
  parseBaselineArtifact,
  type BaselineArtifact,
  type CandidateArtifactDescriptor,
} from './artifacts.js'
import {
  assertEvaluatorOwnedReport,
  type EvaluationReport,
} from './report.js'
import {
  asCanonicalTimestamp,
  asDigest,
  asJsonRecord,
  asRecord,
  asString,
  assertCondition,
  assertIdentity,
  exactKeys,
} from './validation.js'

export interface BaselineLineageRecord {
  readonly schemaVersion: 1
  readonly recordId: string
  readonly baseline: BaselineArtifact
  readonly parentBaselineId: string | null
  readonly sourceCandidateId: string | null
  readonly evaluationReportId: string | null
  readonly createdAt: string
  readonly actor: string
}

export interface BaselineTransitionRecord {
  readonly schemaVersion: 1
  readonly transitionId: string
  readonly kind: 'promotion' | 'rollback'
  readonly fromBaselineId: string
  readonly toBaselineId: string
  readonly candidateId: string | null
  readonly evaluationReportId: string | null
  readonly createdAt: string
  readonly actor: string
}

export interface ManualPromotionInput {
  readonly reportId: string
  readonly candidate: CandidateArtifactDescriptor
  readonly createdAt: string
  readonly actor: string
}

export interface ManualRollbackInput {
  readonly createdAt: string
  readonly actor: string
}

function validateActor(value: JsonValue | undefined, label: string): string {
  return asString(value, label, 256)
}

function materialized<T>(value: unknown): T {
  return materializeJson(value).value as unknown as T
}

export function parseBaselineLineageRecord(raw: unknown): BaselineLineageRecord {
  const record = asJsonRecord(raw, 'lineage record')
  exactKeys(record, [
    'schemaVersion', 'recordId', 'baseline', 'parentBaselineId', 'sourceCandidateId',
    'evaluationReportId', 'createdAt', 'actor',
  ], 'lineage record')
  assertCondition(record.schemaVersion === 1, 'lineage record.schemaVersion must be 1')
  const baseline = parseBaselineArtifact(record.baseline)
  if (record.parentBaselineId !== null) asDigest(record.parentBaselineId, 'lineage record.parentBaselineId')
  if (record.sourceCandidateId !== null) asDigest(record.sourceCandidateId, 'lineage record.sourceCandidateId')
  if (record.evaluationReportId !== null) asDigest(record.evaluationReportId, 'lineage record.evaluationReportId')
  asCanonicalTimestamp(record.createdAt, 'lineage record.createdAt')
  validateActor(record.actor, 'lineage record.actor')
  const isRoot = record.parentBaselineId === null
  if (isRoot) {
    assertCondition(record.sourceCandidateId === null && record.evaluationReportId === null, 'root lineage record cannot have candidate/report provenance')
  } else {
    assertCondition(record.sourceCandidateId !== null && record.evaluationReportId !== null, 'promoted lineage record requires candidate/report provenance')
    assertCondition(record.parentBaselineId !== baseline.baselineId, 'lineage record cannot parent itself')
  }
  assertIdentity(record, 'recordId', 'lineage record')
  return materialized<BaselineLineageRecord>({ ...record, baseline })
}

export function createBaselineLineageRecord(
  input: Omit<BaselineLineageRecord, 'schemaVersion' | 'recordId'>,
): BaselineLineageRecord {
  const semantic = { schemaVersion: 1, ...input }
  return parseBaselineLineageRecord({ ...semantic, recordId: jsonDigest(semantic) })
}

export function parseBaselineTransitionRecord(raw: unknown): BaselineTransitionRecord {
  const record = asJsonRecord(raw, 'baseline transition')
  exactKeys(record, [
    'schemaVersion', 'transitionId', 'kind', 'fromBaselineId', 'toBaselineId',
    'candidateId', 'evaluationReportId', 'createdAt', 'actor',
  ], 'baseline transition')
  assertCondition(record.schemaVersion === 1, 'baseline transition.schemaVersion must be 1')
  assertCondition(record.kind === 'promotion' || record.kind === 'rollback', 'baseline transition.kind is invalid')
  asDigest(record.fromBaselineId, 'baseline transition.fromBaselineId')
  asDigest(record.toBaselineId, 'baseline transition.toBaselineId')
  assertCondition(record.fromBaselineId !== record.toBaselineId, 'baseline transition must change the active baseline')
  if (record.candidateId !== null) asDigest(record.candidateId, 'baseline transition.candidateId')
  if (record.evaluationReportId !== null) asDigest(record.evaluationReportId, 'baseline transition.evaluationReportId')
  if (record.kind === 'promotion') {
    assertCondition(record.candidateId !== null && record.evaluationReportId !== null, 'promotion transition requires candidate/report ids')
  } else {
    assertCondition(record.candidateId === null && record.evaluationReportId === null, 'rollback transition cannot invent candidate/report ids')
  }
  asCanonicalTimestamp(record.createdAt, 'baseline transition.createdAt')
  validateActor(record.actor, 'baseline transition.actor')
  assertIdentity(record, 'transitionId', 'baseline transition')
  return materialized<BaselineTransitionRecord>(record)
}

export function createBaselineTransitionRecord(
  input: Omit<BaselineTransitionRecord, 'schemaVersion' | 'transitionId'>,
): BaselineTransitionRecord {
  const semantic = { schemaVersion: 1, ...input }
  return parseBaselineTransitionRecord({ ...semantic, transitionId: jsonDigest(semantic) })
}

export function derivePromotedBaseline(
  parent: BaselineArtifact,
  candidate: CandidateArtifactDescriptor,
  report: EvaluationReport,
): BaselineArtifact {
  assertCondition(candidate.dshIdentity === parent.dshIdentity, 'candidate DSH identity differs from active baseline')
  assertCondition(candidate.catalogId === parent.catalogId, 'candidate catalog identity differs from active baseline')
  const artifactIds = [...new Set([...parent.artifactIds, candidate.artifactDigest])].sort()
  return createBaselineArtifact({
    dshIdentity: parent.dshIdentity,
    catalogId: parent.catalogId,
    compositionDigest: jsonDigest({
      parentBaselineId: parent.baselineId,
      parentCompositionDigest: parent.compositionDigest,
      candidate,
      evaluationReportId: report.reportId,
    }),
    artifactIds,
  })
}

export class BaselineLineageStore {
  readonly #baselines = new Map<string, BaselineArtifact>()
  readonly #latestLineage = new Map<string, BaselineLineageRecord>()
  readonly #reports = new Map<string, EvaluationReport>()
  readonly #reportCandidates = new Map<string, CandidateArtifactDescriptor>()
  readonly #records: BaselineLineageRecord[] = []
  readonly #transitions: BaselineTransitionRecord[] = []
  #activeBaselineId: string

  constructor(input: {
    readonly initialBaseline: BaselineArtifact
    readonly createdAt: string
    readonly actor: string
  }) {
    const baseline = parseBaselineArtifact(input.initialBaseline)
    const root = createBaselineLineageRecord({
      baseline,
      parentBaselineId: null,
      sourceCandidateId: null,
      evaluationReportId: null,
      createdAt: input.createdAt,
      actor: input.actor,
    })
    this.#baselines.set(baseline.baselineId, baseline)
    this.#latestLineage.set(baseline.baselineId, root)
    this.#records.push(root)
    this.#activeBaselineId = baseline.baselineId
    Object.freeze(this)
  }

  get activeBaseline(): BaselineArtifact {
    const baseline = this.#baselines.get(this.#activeBaselineId)
    assertCondition(baseline !== undefined, 'active baseline artifact is missing')
    return baseline
  }

  get records(): readonly BaselineLineageRecord[] {
    return Object.freeze([...this.#records])
  }

  get transitions(): readonly BaselineTransitionRecord[] {
    return Object.freeze([...this.#transitions])
  }

  get reportIds(): readonly string[] {
    return Object.freeze([...this.#reports.keys()])
  }

  getBaseline(baselineId: string): BaselineArtifact | undefined {
    return this.#baselines.get(baselineId)
  }

  addReport(report: EvaluationReport, candidate: CandidateArtifactDescriptor): void {
    assertEvaluatorOwnedReport(report)
    assertCompilerOwnedCandidateDescriptor(candidate)
    assertCondition(report.candidateId === candidate.candidateId, 'stored report candidate identity differs')
    assertCondition(report.candidateArtifactDigest === candidate.artifactDigest, 'stored report candidate artifact differs')
    const existing = this.#reports.get(report.reportId)
    if (existing !== undefined) {
      assertCondition(existing === report, 'report id collision does not reference the stored evaluator-owned object')
      const storedCandidate = this.#reportCandidates.get(report.reportId)
      assertCondition(storedCandidate !== undefined, 'stored report candidate descriptor is missing')
      assertCondition(jsonDigest(storedCandidate) === jsonDigest(candidate), 'report candidate differs from the stored descriptor')
      return
    }
    this.#reports.set(report.reportId, report)
    this.#reportCandidates.set(report.reportId, candidate)
  }

  promote(input: ManualPromotionInput): BaselineArtifact {
    const report = this.#reports.get(input.reportId)
    assertCondition(report !== undefined, 'promotion report is not stored')
    assertEvaluatorOwnedReport(report)
    assertCompilerOwnedCandidateDescriptor(input.candidate)
    const evaluatedCandidate = this.#reportCandidates.get(input.reportId)
    assertCondition(evaluatedCandidate !== undefined, 'promotion report candidate descriptor is missing')
    assertCondition(jsonDigest(evaluatedCandidate) === jsonDigest(input.candidate), 'promotion requires the exact evaluated candidate descriptor')
    asCanonicalTimestamp(input.createdAt, 'promotion.createdAt')
    validateActor(input.actor, 'promotion.actor')
    const parent = this.activeBaseline
    assertCondition(report.integrity.status === 'valid', 'promotion requires a valid report')
    assertCondition(report.decision.status === 'eligible', 'promotion requires an eligible report')
    assertCondition(report.baselineId === parent.baselineId, 'promotion report does not target the active baseline')
    assertCondition(report.candidateId === input.candidate.candidateId, 'promotion candidate identity differs from report')
    assertCondition(report.candidateArtifactDigest === input.candidate.artifactDigest, 'promotion candidate artifact differs from report')

    const next = derivePromotedBaseline(parent, input.candidate, report)
    const lineage = createBaselineLineageRecord({
      baseline: next,
      parentBaselineId: parent.baselineId,
      sourceCandidateId: input.candidate.candidateId,
      evaluationReportId: report.reportId,
      createdAt: input.createdAt,
      actor: input.actor,
    })
    const transition = createBaselineTransitionRecord({
      kind: 'promotion',
      fromBaselineId: parent.baselineId,
      toBaselineId: next.baselineId,
      candidateId: input.candidate.candidateId,
      evaluationReportId: report.reportId,
      createdAt: input.createdAt,
      actor: input.actor,
    })

    const existing = this.#baselines.get(next.baselineId)
    if (existing !== undefined) {
      assertCondition(jsonDigest(existing) === jsonDigest(next), 'promoted baseline id collides with different content')
    }
    this.#baselines.set(next.baselineId, next)
    this.#latestLineage.set(next.baselineId, lineage)
    this.#records.push(lineage)
    this.#transitions.push(transition)
    this.#activeBaselineId = next.baselineId
    return next
  }

  rollback(input: ManualRollbackInput): BaselineArtifact {
    asCanonicalTimestamp(input.createdAt, 'rollback.createdAt')
    validateActor(input.actor, 'rollback.actor')
    const active = this.activeBaseline
    const lineage = this.#latestLineage.get(active.baselineId)
    assertCondition(lineage !== undefined, 'active baseline lineage is missing')
    assertCondition(lineage.parentBaselineId !== null, 'active baseline has no rollback parent')
    const parent = this.#baselines.get(lineage.parentBaselineId)
    assertCondition(parent !== undefined, 'stored rollback parent artifact is missing')
    const transition = createBaselineTransitionRecord({
      kind: 'rollback',
      fromBaselineId: active.baselineId,
      toBaselineId: parent.baselineId,
      candidateId: null,
      evaluationReportId: null,
      createdAt: input.createdAt,
      actor: input.actor,
    })
    this.#transitions.push(transition)
    this.#activeBaselineId = parent.baselineId
    return parent
  }
}
