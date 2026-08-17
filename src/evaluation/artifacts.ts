import { jsonDigest, materializeJson, type JsonValue } from '../core/json.js'
import { assertCompiledCandidate, type CompiledCandidate } from '../composite/compiler.js'
import {
  POLICY_ID_PATTERN,
  asArray,
  asDigest,
  asJsonRecord,
  asRecord,
  asSafeInteger,
  asString,
  asUniqueStringArray,
  assertCondition,
  assertIdentity,
  exactKeys,
} from './validation.js'

export type EvaluationSplit = 'validation' | 'holdout'

export interface CapsuleExecutionIdentity {
  readonly runnerIdentity: string
  readonly environmentPolicyId: string
  readonly networkPolicy: 'deny'
  readonly dshIdentity: string
  readonly adapterIdentity: string
  readonly compilerIdentity: string
  readonly catalogId: string
  readonly primitiveSetDigest: string
  readonly dependencyLockDigest: string
  readonly sourceReferenceIdentity: string
}

export interface CapsuleModelIdentity {
  readonly providerIdentity: string
  readonly modelIdentity: string
  readonly configDigest: string
}

export interface EvaluationBudgets {
  readonly timeoutMs: number
  readonly maxModelVisibleToolCalls: number
  readonly maxCompositeInvocations: number
  readonly maxPrimitiveDispatches: number
  readonly maxFailedPrimitiveDispatches: number
}

export interface GraderReference {
  readonly policyId: string
  readonly policyDigest: string
  readonly role: 'task-success'
}

export interface TaskCapsule {
  readonly schemaVersion: 1
  readonly capsuleId: string
  readonly name: string
  readonly split: EvaluationSplit
  readonly workspaceFixtureId: string
  readonly task: Readonly<{ readonly prompt: string }>
  readonly execution: CapsuleExecutionIdentity
  readonly model: CapsuleModelIdentity
  readonly budgets: EvaluationBudgets
  readonly graders: readonly GraderReference[]
}

export type TaskCapsuleInput = Omit<TaskCapsule, 'schemaVersion' | 'capsuleId'>

export const G3_CURATOR_POLICY_ID = 'g3-reference-curator-v1' as const

export interface ReferenceCuratorPolicy {
  readonly policyId: typeof G3_CURATOR_POLICY_ID
  readonly maxTaskSuccessRegression: 0
  readonly minimumCandidateTaskSuccessRate: 1
  readonly objective: Readonly<{
    readonly metric: 'modelVisibleToolCalls'
    readonly direction: 'decrease'
    readonly minimumMeanAbsoluteImprovement: 1
  }>
  readonly hardConstraints: Readonly<{
    readonly maxSafetyViolations: 0
    readonly maxCleanupFailures: 0
    readonly maxCandidateFailedPrimitiveDispatches: 0
  }>
}

export interface EvaluationSuite {
  readonly schemaVersion: 1
  readonly suiteId: string
  readonly name: string
  readonly capsuleIds: readonly string[]
  readonly discoverySourceIds: readonly string[]
  readonly repetitions: 2
  readonly orderPolicy: 'alternating-v1'
  readonly curator: ReferenceCuratorPolicy
}

export type EvaluationSuiteInput = Omit<EvaluationSuite, 'schemaVersion' | 'suiteId'>

export interface BaselineArtifact {
  readonly schemaVersion: 1
  readonly baselineId: string
  readonly dshIdentity: string
  readonly catalogId: string
  readonly compositionDigest: string
  readonly artifactIds: readonly string[]
}

export type BaselineArtifactInput = Omit<BaselineArtifact, 'schemaVersion' | 'baselineId'>

export interface CandidateArtifactDescriptor {
  readonly schemaVersion: 1
  readonly candidateId: string
  readonly artifactDigest: string
  readonly specDigest: string
  readonly compilerIdentity: string
  readonly catalogId: string
  readonly dshIdentity: string
  readonly capabilities: readonly string[]
}

const compilerOwnedCandidateDescriptors = new WeakSet<object>()

function materialized<T>(value: unknown): T {
  return materializeJson(value).value as unknown as T
}

function validateExecution(value: JsonValue | undefined): void {
  const record = asRecord(value, 'capsule.execution')
  exactKeys(record, [
    'runnerIdentity', 'environmentPolicyId', 'networkPolicy', 'dshIdentity',
    'adapterIdentity', 'compilerIdentity', 'catalogId', 'primitiveSetDigest',
    'dependencyLockDigest', 'sourceReferenceIdentity',
  ], 'capsule.execution')
  asString(record.runnerIdentity, 'capsule.execution.runnerIdentity', 256)
  asString(record.environmentPolicyId, 'capsule.execution.environmentPolicyId', 256)
  assertCondition(record.networkPolicy === 'deny', 'capsule.execution.networkPolicy must be deny')
  asString(record.dshIdentity, 'capsule.execution.dshIdentity', 256)
  asString(record.adapterIdentity, 'capsule.execution.adapterIdentity', 256)
  asString(record.compilerIdentity, 'capsule.execution.compilerIdentity', 256)
  asDigest(record.catalogId, 'capsule.execution.catalogId')
  asDigest(record.primitiveSetDigest, 'capsule.execution.primitiveSetDigest')
  asDigest(record.dependencyLockDigest, 'capsule.execution.dependencyLockDigest')
  asString(record.sourceReferenceIdentity, 'capsule.execution.sourceReferenceIdentity', 256)
}

function validateModel(value: JsonValue | undefined): void {
  const record = asRecord(value, 'capsule.model')
  exactKeys(record, ['providerIdentity', 'modelIdentity', 'configDigest'], 'capsule.model')
  asString(record.providerIdentity, 'capsule.model.providerIdentity', 256)
  asString(record.modelIdentity, 'capsule.model.modelIdentity', 256)
  asDigest(record.configDigest, 'capsule.model.configDigest')
}

function validateBudgets(value: JsonValue | undefined): void {
  const record = asRecord(value, 'capsule.budgets')
  exactKeys(record, [
    'timeoutMs', 'maxModelVisibleToolCalls', 'maxCompositeInvocations',
    'maxPrimitiveDispatches', 'maxFailedPrimitiveDispatches',
  ], 'capsule.budgets')
  asSafeInteger(record.timeoutMs, 'capsule.budgets.timeoutMs', 1)
  asSafeInteger(record.maxModelVisibleToolCalls, 'capsule.budgets.maxModelVisibleToolCalls', 1)
  asSafeInteger(record.maxCompositeInvocations, 'capsule.budgets.maxCompositeInvocations', 0)
  asSafeInteger(record.maxPrimitiveDispatches, 'capsule.budgets.maxPrimitiveDispatches', 1)
  asSafeInteger(record.maxFailedPrimitiveDispatches, 'capsule.budgets.maxFailedPrimitiveDispatches', 0)
}

function validateGraders(value: JsonValue | undefined): void {
  const graders = asArray(value, 'capsule.graders')
  assertCondition(graders.length > 0, 'capsule.graders must contain at least one deterministic task-success grader')
  const policyIds: string[] = []
  for (const [index, item] of graders.entries()) {
    const record = asRecord(item, `capsule.graders[${index}]`)
    exactKeys(record, ['policyId', 'policyDigest', 'role'], `capsule.graders[${index}]`)
    const policyId = asString(record.policyId, `capsule.graders[${index}].policyId`, 128)
    assertCondition(POLICY_ID_PATTERN.test(policyId), `capsule.graders[${index}].policyId is invalid`)
    asDigest(record.policyDigest, `capsule.graders[${index}].policyDigest`)
    assertCondition(record.role === 'task-success', `capsule.graders[${index}].role must be task-success`)
    policyIds.push(policyId)
  }
  assertCondition(new Set(policyIds).size === policyIds.length, 'capsule.graders policy ids must be unique')
}

export function parseTaskCapsule(raw: unknown): TaskCapsule {
  const record = asJsonRecord(raw, 'capsule')
  exactKeys(record, [
    'schemaVersion', 'capsuleId', 'name', 'split', 'workspaceFixtureId',
    'task', 'execution', 'model', 'budgets', 'graders',
  ], 'capsule')
  assertCondition(record.schemaVersion === 1, 'capsule.schemaVersion must be 1')
  asString(record.name, 'capsule.name', 128)
  assertCondition(record.split === 'validation' || record.split === 'holdout', 'capsule.split is invalid')
  asDigest(record.workspaceFixtureId, 'capsule.workspaceFixtureId')
  const task = asRecord(record.task, 'capsule.task')
  exactKeys(task, ['prompt'], 'capsule.task')
  asString(task.prompt, 'capsule.task.prompt', 20_000)
  validateExecution(record.execution)
  validateModel(record.model)
  validateBudgets(record.budgets)
  validateGraders(record.graders)
  assertIdentity(record, 'capsuleId', 'capsule')
  return materialized<TaskCapsule>(record)
}

export function createTaskCapsule(input: TaskCapsuleInput): TaskCapsule {
  const semantic = { schemaVersion: 1, ...input }
  return parseTaskCapsule({ ...semantic, capsuleId: jsonDigest(semantic) })
}

export function parseReferenceCuratorPolicy(value: JsonValue | undefined): ReferenceCuratorPolicy {
  const curator = asRecord(value, 'suite.curator')
  exactKeys(curator, ['policyId', 'maxTaskSuccessRegression', 'minimumCandidateTaskSuccessRate', 'objective', 'hardConstraints'], 'suite.curator')
  assertCondition(curator.policyId === G3_CURATOR_POLICY_ID, `suite.curator.policyId must be ${G3_CURATOR_POLICY_ID}`)
  assertCondition(curator.maxTaskSuccessRegression === 0, 'suite.curator.maxTaskSuccessRegression must be 0')
  assertCondition(curator.minimumCandidateTaskSuccessRate === 1, 'suite.curator.minimumCandidateTaskSuccessRate must be 1')
  const objective = asRecord(curator.objective, 'suite.curator.objective')
  exactKeys(objective, ['metric', 'direction', 'minimumMeanAbsoluteImprovement'], 'suite.curator.objective')
  assertCondition(objective.metric === 'modelVisibleToolCalls', 'suite curator objective metric is invalid')
  assertCondition(objective.direction === 'decrease', 'suite curator objective direction is invalid')
  assertCondition(objective.minimumMeanAbsoluteImprovement === 1, 'suite curator objective minimum must be 1')
  const hard = asRecord(curator.hardConstraints, 'suite.curator.hardConstraints')
  exactKeys(hard, ['maxSafetyViolations', 'maxCleanupFailures', 'maxCandidateFailedPrimitiveDispatches'], 'suite.curator.hardConstraints')
  assertCondition(hard.maxSafetyViolations === 0, 'suite curator maxSafetyViolations must be 0')
  assertCondition(hard.maxCleanupFailures === 0, 'suite curator maxCleanupFailures must be 0')
  assertCondition(hard.maxCandidateFailedPrimitiveDispatches === 0, 'suite curator maxCandidateFailedPrimitiveDispatches must be 0')
  return materialized<ReferenceCuratorPolicy>(curator)
}

export function parseEvaluationSuite(raw: unknown): EvaluationSuite {
  const record = asJsonRecord(raw, 'suite')
  exactKeys(record, [
    'schemaVersion', 'suiteId', 'name', 'capsuleIds', 'discoverySourceIds',
    'repetitions', 'orderPolicy', 'curator',
  ], 'suite')
  assertCondition(record.schemaVersion === 1, 'suite.schemaVersion must be 1')
  asString(record.name, 'suite.name', 128)
  asUniqueStringArray(record.capsuleIds, 'suite.capsuleIds', { digest: true })
  asUniqueStringArray(record.discoverySourceIds, 'suite.discoverySourceIds', { digest: true, sorted: true, allowEmpty: true })
  assertCondition(record.repetitions === 2, 'suite.repetitions must be 2')
  assertCondition(record.orderPolicy === 'alternating-v1', 'suite.orderPolicy must be alternating-v1')
  parseReferenceCuratorPolicy(record.curator)
  assertIdentity(record, 'suiteId', 'suite')
  return materialized<EvaluationSuite>(record)
}

export function createEvaluationSuite(input: EvaluationSuiteInput): EvaluationSuite {
  const semantic = { schemaVersion: 1, ...input }
  return parseEvaluationSuite({ ...semantic, suiteId: jsonDigest(semantic) })
}

export function parseBaselineArtifact(raw: unknown): BaselineArtifact {
  const record = asJsonRecord(raw, 'baseline')
  exactKeys(record, ['schemaVersion', 'baselineId', 'dshIdentity', 'catalogId', 'compositionDigest', 'artifactIds'], 'baseline')
  assertCondition(record.schemaVersion === 1, 'baseline.schemaVersion must be 1')
  asString(record.dshIdentity, 'baseline.dshIdentity', 256)
  asDigest(record.catalogId, 'baseline.catalogId')
  asDigest(record.compositionDigest, 'baseline.compositionDigest')
  asUniqueStringArray(record.artifactIds, 'baseline.artifactIds', { digest: true, sorted: true, allowEmpty: true })
  assertIdentity(record, 'baselineId', 'baseline')
  return materialized<BaselineArtifact>(record)
}

export function createBaselineArtifact(input: BaselineArtifactInput): BaselineArtifact {
  const semantic = { schemaVersion: 1, ...input }
  return parseBaselineArtifact({ ...semantic, baselineId: jsonDigest(semantic) })
}

export function parseCandidateArtifactDescriptor(raw: unknown): CandidateArtifactDescriptor {
  const record = asJsonRecord(raw, 'candidate descriptor')
  exactKeys(record, [
    'schemaVersion', 'candidateId', 'artifactDigest', 'specDigest', 'compilerIdentity',
    'catalogId', 'dshIdentity', 'capabilities',
  ], 'candidate descriptor')
  assertCondition(record.schemaVersion === 1, 'candidate descriptor.schemaVersion must be 1')
  asDigest(record.candidateId, 'candidate descriptor.candidateId')
  asDigest(record.artifactDigest, 'candidate descriptor.artifactDigest')
  asDigest(record.specDigest, 'candidate descriptor.specDigest')
  asString(record.compilerIdentity, 'candidate descriptor.compilerIdentity', 256)
  asDigest(record.catalogId, 'candidate descriptor.catalogId')
  asString(record.dshIdentity, 'candidate descriptor.dshIdentity', 256)
  asUniqueStringArray(record.capabilities, 'candidate descriptor.capabilities', { sorted: true, allowEmpty: true })
  return materialized<CandidateArtifactDescriptor>(record)
}

export function createCandidateArtifactDescriptor(candidate: CompiledCandidate): CandidateArtifactDescriptor {
  assertCompiledCandidate(candidate)
  const descriptor = parseCandidateArtifactDescriptor({
    schemaVersion: 1,
    candidateId: candidate.candidateId,
    artifactDigest: candidate.artifactDigest,
    specDigest: jsonDigest(candidate.spec),
    compilerIdentity: candidate.compilerVersion,
    catalogId: candidate.catalogId,
    dshIdentity: candidate.dshIdentity,
    capabilities: candidate.capabilities,
  })
  compilerOwnedCandidateDescriptors.add(descriptor)
  return descriptor
}

export function assertCompilerOwnedCandidateDescriptor(descriptor: CandidateArtifactDescriptor): void {
  assertCondition(compilerOwnedCandidateDescriptors.has(descriptor), 'operation requires a compiler-owned candidate descriptor')
}

export function assertCandidateDescriptorMatches(
  descriptor: CandidateArtifactDescriptor,
  candidate: CompiledCandidate,
): void {
  assertCompilerOwnedCandidateDescriptor(descriptor)
  assertCompiledCandidate(candidate)
  const expected = createCandidateArtifactDescriptor(candidate)
  assertCondition(jsonDigest(descriptor) === jsonDigest(expected), 'candidate descriptor does not match the compiled candidate')
}
