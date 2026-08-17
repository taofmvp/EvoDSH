import { jsonDigest, materializeJson, type JsonValue } from '../core/json.js'
import type { GraderReference, TaskCapsule } from './artifacts.js'
import { DIGEST_PATTERN, POLICY_ID_PATTERN, assertCondition } from './validation.js'

export interface GraderWorkspaceView {
  read(path: string): string
  list(): readonly string[]
}

export interface DeterministicGraderInput {
  readonly capsule: TaskCapsule
  readonly result: JsonValue | null
  readonly workspace: GraderWorkspaceView
}

export interface DeterministicGraderOutput {
  readonly passed: boolean
  readonly evidence: JsonValue
}

export interface DeterministicGraderPolicy {
  readonly id: string
  readonly digest: string
  grade(input: DeterministicGraderInput): DeterministicGraderOutput | Promise<DeterministicGraderOutput>
}

export interface GraderOutcome {
  readonly policyId: string
  readonly passed: boolean
  readonly evidenceDigest: string
}

export class GraderRegistry {
  readonly policyReferences: readonly GraderReference[]
  readonly #policies: ReadonlyMap<string, DeterministicGraderPolicy>

  constructor(policies: readonly DeterministicGraderPolicy[]) {
    const byId = new Map<string, DeterministicGraderPolicy>()
    for (const policy of policies) {
      assertCondition(POLICY_ID_PATTERN.test(policy.id), `grader policy id is invalid: ${policy.id}`)
      assertCondition(DIGEST_PATTERN.test(policy.digest), `grader policy digest is invalid: ${policy.id}`)
      assertCondition(!byId.has(policy.id), `duplicate grader policy: ${policy.id}`)
      assertCondition(typeof policy.grade === 'function', `grader policy implementation is missing: ${policy.id}`)
      byId.set(policy.id, Object.freeze({ id: policy.id, digest: policy.digest, grade: policy.grade }))
    }
    assertCondition(byId.size > 0, 'grader registry must not be empty')
    this.#policies = byId
    this.policyReferences = Object.freeze([...byId.values()]
      .map(policy => Object.freeze({ policyId: policy.id, policyDigest: policy.digest, role: 'task-success' as const }))
      .sort((left, right) => left.policyId.localeCompare(right.policyId)))
    Object.freeze(this)
  }

  resolve(reference: GraderReference): DeterministicGraderPolicy {
    const policy = this.#policies.get(reference.policyId)
    assertCondition(policy !== undefined, `grader policy is not registered: ${reference.policyId}`)
    assertCondition(policy.digest === reference.policyDigest, `grader policy digest drifted: ${reference.policyId}`)
    assertCondition(reference.role === 'task-success', `grader role is unsupported: ${reference.policyId}`)
    return policy
  }

  assertCapsule(capsule: TaskCapsule): void {
    for (const reference of capsule.graders) this.resolve(reference)
  }

  async grade(
    reference: GraderReference,
    input: DeterministicGraderInput,
  ): Promise<GraderOutcome> {
    const policy = this.resolve(reference)
    const output = await policy.grade(input)
    assertCondition(typeof output === 'object' && output !== null, `grader output is invalid: ${reference.policyId}`)
    assertCondition(typeof output.passed === 'boolean', `grader passed flag is invalid: ${reference.policyId}`)
    const evidence = materializeJson(output.evidence).value
    return Object.freeze({ policyId: policy.id, passed: output.passed, evidenceDigest: jsonDigest(evidence) })
  }
}

export function createGraderPolicyDigest(id: string, version: string, config: JsonValue): string {
  assertCondition(POLICY_ID_PATTERN.test(id), `grader policy id is invalid: ${id}`)
  assertCondition(POLICY_ID_PATTERN.test(version), `grader policy version is invalid: ${version}`)
  return jsonDigest({ id, version, config: materializeJson(config).value })
}
