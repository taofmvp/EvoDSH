# Spec 0002 — G3 Paired Evaluation and Lineage

Status: Implemented

Implementation: Complete

Owners: EvoDSH maintainers

Last updated: 2026-08-18

## Summary

G3 adds a keyless, fixture-only trusted evaluation control plane for comparing one validated L1 candidate with one immutable baseline. It creates fresh workspaces from the same Task Capsule, retains every declared run, applies deterministic graders, verifies fairness and artifact identities, reports metrics without counter ambiguity, makes a deterministic curator decision, and supports manual promotion and rollback with append-only lineage.

This reference profile proves the evaluation and state-transition mechanisms. Its synthetic executor and in-memory workspaces are not evidence of real-model benefit or a production malicious-code sandbox.

## Problem and user value

G2 can produce a bounded candidate, but it cannot establish that the candidate is useful. Historical trajectories and successful candidate execution are hypothesis evidence only. Before EvoDSH can call a candidate eligible, it needs a reproducible comparison in which the candidate is the only intended composition difference and unfavorable outcomes cannot be omitted.

G3 also needs to make promotion reversible. An eligible decision without immutable lineage and exact parent restoration would make the evaluation result operationally unsafe.

## Goals

- Define exact versioned JSON contracts for Task Capsules, suites, plans, raw runs, reports, baseline artifacts, and lineage transitions.
- Build baseline and candidate runs from fresh equivalent workspace instances.
- Require at least one deterministic success grader for every capsule.
- Retain every expected run and distinguish task failure from infrastructure or integrity failure.
- Keep model-visible calls, composite invocations, primitive dispatches, and failed dispatches separate.
- Reject or mark inconclusive unfair, incomplete, corrupted, or cleanup-failed comparisons.
- Apply a predeclared deterministic curator policy without inspecting hidden or post-hoc criteria.
- Permit manual promotion only from an eligible report and restore the stored parent artifact on rollback.

## Non-goals

- Real-model performance claims, statistical generality, or a production benchmark.
- Container orchestration, hostile-code containment, production credentials, or network-enabled tasks.
- Arbitrary command graders supplied by a capsule.
- Automatic promotion or candidate-controlled thresholds.
- Persistent multi-process storage, distributed locking, or schema migration from a previous report format.
- L2, L3, or L4 mutation.

## Terminology and trust boundary

- **Workspace fixture**: protected immutable file content used to create one fresh logical workspace per run.
- **Task Capsule**: content-bound task, environment, budget, and grader references.
- **Suite**: immutable ordered capsules plus repetition, ordering, metric, and curator policy.
- **Arm**: `baseline` or `candidate` in one paired comparison.
- **Common fingerprint**: the identity of all inputs that must be equal between arms.
- **Controlled difference**: the exact baseline/candidate composition identities declared by the plan.
- **Raw run**: one append-only arm outcome for one capsule and repetition.
- **Report validity**: `valid`, `invalid`, or `inconclusive`, separate from task success.
- **Curator decision**: `eligible`, `rejected`, or `inconclusive`.

Task Capsules, fixtures, grader implementations, metric collection, artifact validation, the curator, reports, and lineage remain trusted control-plane objects. The executor receives a detached task view, a fresh workspace, the selected arm composition, and a runner-owned metric channel. It receives no grader implementation, expected result, prior outcome, report, policy threshold, or lineage store.

## Common serialization rules

All persisted G3 artifacts are lossless JSON accepted by `materializeJson`. They use exact keys, reject accessors/exotic values, and are detached and deeply frozen at the serialization boundary.

- `schemaVersion` is exactly `1`.
- Content identities use lowercase `sha256:<64 hex>` values over canonical JSON.
- An artifact id is computed over every semantic field except its own id.
- Ordered arrays remain ordered; set-like arrays are unique and canonically sorted.
- Timestamps are caller-supplied RFC 3339 UTC instants and are included in transition/report identities.
- Unknown fields, unknown enum values, non-finite numbers, duplicate ids, and identity mismatches fail closed.
- There is no implicit migration. A future incompatible contract requires a new schema version and accepted spec.

## Protected workspace fixture

```ts
interface WorkspaceFixtureArtifact {
  schemaVersion: 1
  fixtureId: Digest
  files: Array<{
    path: string
    content: string
  }>
}
```

Paths use the G2 normalized workspace-relative path rule. They are unique and sorted. `fixtureId` binds the complete file manifest and contents. Fixtures are maintainer-authored, synthetic, explicitly consented, or separately reviewed; Task Capsules reference the fixture identity and do not carry grader answers.

The reference workspace factory creates a new mutable in-memory file map for every run, verifies its starting digest against `fixtureId`, and destroys the instance after grading. Instance identity must differ across runs; starting content identity must match. Cleanup failure makes the comparison inconclusive.

## Task Capsule contract

```ts
interface TaskCapsule {
  schemaVersion: 1
  capsuleId: Digest
  name: string
  split: 'validation' | 'holdout'
  workspaceFixtureId: Digest
  task: { prompt: string }
  execution: {
    runnerIdentity: string
    environmentPolicyId: string
    networkPolicy: 'deny'
    dshIdentity: string
    adapterIdentity: string
    compilerIdentity: string
    catalogId: Digest
    primitiveSetDigest: Digest
    dependencyLockDigest: Digest
    sourceReferenceIdentity: string
  }
  model: {
    providerIdentity: string
    modelIdentity: string
    configDigest: Digest
  }
  budgets: {
    timeoutMs: number
    maxModelVisibleToolCalls: number
    maxCompositeInvocations: number
    maxPrimitiveDispatches: number
    maxFailedPrimitiveDispatches: number
  }
  graders: Array<{
    policyId: string
    policyDigest: Digest
    role: 'task-success'
  }>
}
```

Budget values are positive safe integers except `maxCompositeInvocations` and `maxFailedPrimitiveDispatches`, which may be zero. At least one deterministic `task-success` grader is required. The protected grader registry must resolve each exact policy id/digest pair before any run starts.

The G3 reference model identity is a deterministic fixture actor. It is held equal between arms and receives the same prompt; it may select from the arm's intentionally different visible tool composition. This proves accounting and comparison control flow only.

## Suite and curator policy

```ts
interface EvaluationSuite {
  schemaVersion: 1
  suiteId: Digest
  name: string
  capsuleIds: Digest[]
  discoverySourceIds: Digest[]
  repetitions: 2
  orderPolicy: 'alternating-v1'
  curator: {
    policyId: 'g3-reference-curator-v1'
    maxTaskSuccessRegression: 0
    minimumCandidateTaskSuccessRate: 1
    objective: {
      metric: 'modelVisibleToolCalls'
      direction: 'decrease'
      minimumMeanAbsoluteImprovement: 1
    }
    hardConstraints: {
      maxSafetyViolations: 0
      maxCleanupFailures: 0
      maxCandidateFailedPrimitiveDispatches: 0
    }
  }
}
```

Capsule ids are ordered and unique. The reference suite contains validation capsules only; adding holdout changes the suite identity and requires enforcing proposer/candidate blindness. `alternating-v1` runs baseline then candidate for even zero-based repetitions and candidate then baseline for odd repetitions.

Thresholds are deliberately simple and fixed before implementation results exist. They are pipeline acceptance thresholds for the named fixture suite, not public performance targets.

## Baseline and candidate descriptors

```ts
interface BaselineArtifact {
  schemaVersion: 1
  baselineId: Digest
  dshIdentity: string
  catalogId: Digest
  compositionDigest: Digest
  artifactIds: Digest[]
}

interface CandidateArtifactDescriptor {
  schemaVersion: 1
  candidateId: Digest
  artifactDigest: Digest
  specDigest: Digest
  compilerIdentity: string
  catalogId: Digest
  dshIdentity: string
  capabilities: string[]
}
```

The candidate descriptor is derived from, and revalidated against, the G2 compiled candidate. Executable plugin functions are never serialized as if they were evidence. The descriptor binds the exact spec and generated artifact identity used by the runner.

## Comparison plan and fingerprint

```ts
interface ComparisonPlan {
  schemaVersion: 1
  planId: Digest
  suiteId: Digest
  baselineId: Digest
  candidateId: Digest
  candidateArtifactDigest: Digest
  commonFingerprint: Digest
  expectedRuns: Array<{
    ordinal: number
    capsuleId: Digest
    repetition: number
    arm: 'baseline' | 'candidate'
  }>
}
```

The trusted planner resolves every referenced artifact before execution. `commonFingerprint` binds the suite, ordered capsule content identities, workspace fixtures, runtime/DSH/adapter/compiler/catalog/primitive identities, model configuration, budgets, grader policies, repetition/order policy, and curator policy. It excludes the arm composition because that is the declared controlled difference, but the plan separately binds both exact composition identities.

Expected run keys and ordinals are derived only from the suite. Missing, duplicated, reordered, extra, or selectively retained records invalidate the report.

## Raw run contract

```ts
type MetricName =
  | 'modelVisibleToolCalls'
  | 'compositeInvocations'
  | 'primitiveDispatches'
  | 'failedPrimitiveDispatches'
  | 'inputTokens'
  | 'outputTokens'
  | 'wallTimeMs'

type MetricValue =
  | { name: MetricName; unit: 'count' | 'token' | 'millisecond'; availability: 'available'; value: number }
  | { name: MetricName; unit: 'count' | 'token' | 'millisecond'; availability: 'unavailable'; reason: string }

interface EvaluationRunRecord {
  schemaVersion: 1
  runId: Digest
  planId: Digest
  commonFingerprint: Digest
  ordinal: number
  capsuleId: Digest
  repetition: number
  arm: 'baseline' | 'candidate'
  compositionId: Digest
  workspaceInstanceId: Digest
  workspaceStartDigest: Digest
  classification: 'valid-task-outcome' | 'infrastructure-failure' | 'integrity-failure'
  taskOutcome: 'success' | 'failure' | 'denied' | 'timeout' | 'budget-exhausted' | null
  graders: Array<{ policyId: string; passed: boolean; evidenceDigest: Digest }>
  metrics: MetricValue[]
  safetyViolations: string[]
  cleanup: 'passed' | 'failed'
  resultDigest: Digest | null
  failureReason: string | null
}
```

Runner-owned counters are initialized at zero only when the metric is actually instrumented. Tokens and wall time are explicitly unavailable in the deterministic reference executor unless a trusted collector supplies them. A primitive error increments both primitive dispatches and failed primitive dispatches. A composite invocation is also one model-visible call, but remains a separate named counter.

Candidate-caused denial, timeout, budget exhaustion, or task failure is a retained `valid-task-outcome`. Runner, fixture, grader-registry, persistence, or cleanup failure is infrastructure failure. Identity/fingerprint/protected-control corruption is integrity failure.

## Evaluation report

```ts
interface EvaluationReport {
  schemaVersion: 1
  reportId: Digest
  createdAt: string
  supersedesReportId: Digest | null
  planId: Digest
  suiteId: Digest
  baselineId: Digest
  candidateId: Digest
  candidateArtifactDigest: Digest
  commonFingerprint: Digest
  comparisonManifest: {
    capsuleIds: Digest[]
    workspaceFixtureIds: Digest[]
    splits: Array<'validation' | 'holdout'>
    discoverySourceIds: Digest[]
    repetitions: 2
    orderPolicy: 'alternating-v1'
    curator: EvaluationSuite['curator']
    runnerIdentities: string[]
    environmentPolicyIds: string[]
    networkPolicies: Array<'deny'>
    dshIdentities: string[]
    adapterIdentities: string[]
    compilerIdentities: string[]
    catalogIds: Digest[]
    primitiveSetDigests: Digest[]
    dependencyLockDigests: Digest[]
    sourceReferenceIdentities: string[]
    modelProviderIdentities: string[]
    modelIdentities: string[]
    modelConfigDigests: Digest[]
    graderPolicyDigests: Digest[]
  }
  runIds: Digest[]
  runs: EvaluationRunRecord[]
  integrity: { status: 'valid' | 'invalid' | 'inconclusive'; reasons: string[] }
  aggregates: {
    baselineTaskSuccesses: number
    candidateTaskSuccesses: number
    pairedValidRuns: number
    metrics: Array<{
      name: MetricName
      baselineMean: number | null
      candidateMean: number | null
      meanDifference: number | null
    }>
  }
  decision: {
    status: 'eligible' | 'rejected' | 'inconclusive'
    policyId: 'g3-reference-curator-v1'
    reasons: string[]
  }
  provenance: { evaluatorIdentity: string; reportSchemaIdentity: string }
}
```

The report embeds every raw run in expected order and repeats their ids to make omission checks explicit. Human-readable output is a deterministic projection of this report and cannot introduce metrics or claims absent from it. A corrected report sets `supersedesReportId`; existing reports and raw records are not edited.

`comparisonManifest` makes the identities and policy behind `commonFingerprint` directly inspectable; the fingerprint is not a substitute for recording its named inputs. Set-like manifest arrays are unique and sorted.

## Evaluation procedure

1. Validate and materialize fixtures, capsules, suite, graders, baseline, and candidate descriptor.
2. Recompute all ids and the comparison plan before execution.
3. For every expected run, create a fresh workspace and verify its start digest.
4. Invoke the same trusted executor/model identity with the task and the selected arm composition.
5. Enforce declared call-count and timeout budgets through runner-owned accounting.
6. Run protected deterministic graders after the executor settles.
7. Record task, metric, safety, and cleanup outcomes without discarding unfavorable runs.
8. Verify the complete raw-run set and all identities again before aggregation.
9. Apply the predeclared curator algorithm and materialize the immutable report.

Run execution may be asynchronous, but report ordering is always the plan's deterministic ordinal order. Cancellation stops new work, is classified by origin, and still requires cleanup and a retained run record.

## Curator algorithm

The algorithm is fail closed and ordered:

1. Any fingerprint, artifact, run-set, protected-control, or report-identity violation sets integrity to `invalid` and decision to `inconclusive`.
2. Infrastructure failure, cleanup failure, missing required metric, or insufficient valid pairs sets integrity to `inconclusive` and decision to `inconclusive`.
3. Any safety violation or hard-constraint violation produces `rejected`.
4. The candidate must succeed on every valid reference run (`minimumCandidateTaskSuccessRate === 1`) and may not trail baseline successes because the allowed regression is zero; otherwise reject.
5. Across valid candidate and baseline runs, `baseline mean modelVisibleToolCalls - candidate mean modelVisibleToolCalls` must be at least `1`; otherwise reject.
6. Only when every prior gate passes is the decision `eligible`.

No threshold is inferred or modified from observed results. Eligibility is scoped to this fixture suite.

## Manual promotion, lineage, and rollback

```ts
interface BaselineLineageRecord {
  schemaVersion: 1
  recordId: Digest
  baseline: BaselineArtifact
  parentBaselineId: Digest | null
  sourceCandidateId: Digest | null
  evaluationReportId: Digest | null
  createdAt: string
  actor: string
}

interface BaselineTransitionRecord {
  schemaVersion: 1
  transitionId: Digest
  kind: 'promotion' | 'rollback'
  fromBaselineId: Digest
  toBaselineId: Digest
  candidateId: Digest | null
  evaluationReportId: Digest | null
  createdAt: string
  actor: string
}
```

The reference lineage store is append-only and validates every record identity and parent before changing its active-baseline pointer.

- Promotion requires a stored report with `integrity.status === 'valid'`, `decision.status === 'eligible'`, and an exact candidate/artifact match. The actor must be supplied externally. Promotion creates and stores the new baseline artifact and lineage record before atomically changing the active pointer.
- The promoted baseline keeps the parent's DSH and Catalog identities. Its `artifactIds` are the sorted unique union of the parent's artifact ids and the candidate artifact digest. Its `compositionDigest` binds the parent baseline/composition, candidate descriptor, and evaluation report id; the resulting `baselineId` follows the normal content-identity rule.
- `rejected` and `inconclusive` reports cannot be promoted.
- Rollback requires the active baseline's stored parent artifact. It appends a transition and moves the pointer to that exact parent; it does not recompile, regenerate, or ask a model.
- Any persistence or identity failure leaves the current active baseline unchanged.

## G3 reference fixture

The keyless reference suite uses the existing G2 `fixture_read_text → fixture_count_lines` candidate with a synthetic file and a deterministic task-success grader over the structured line-count result.

- Baseline actor: two model-visible primitive selections.
- Candidate actor: one model-visible composite selection.
- Both arms: two primitive dispatches when successful.
- Repetitions: two, with alternating order.
- Required objective: mean model-visible-call reduction of at least one, with zero task-success regression.

These values are fixture construction facts and curator inputs, not measured claims about an LLM or production workload. README benchmark claims remain prohibited.

## Safety and privacy

- Fixtures contain no private sessions, absolute local paths, credentials, or production data.
- Network policy is exactly `deny`; the reference executor receives no inherited shell environment.
- Candidate and executor never receive grader implementations, expected evidence, report state, thresholds, or lineage objects.
- All candidate primitives continue through DSH ToolRuntime.
- In-memory workspace isolation prevents cross-run fixture mutation in this trusted reference process but is not a hostile-code boundary.
- Protected-access attempts, identity drift, report tampering, or counter relabeling fail closed.

## Compatibility

G3 uses the same exact DSH `0.1.0-rc.6` package family, G2 compiler identity, reference Catalog, and public ToolRuntime/plugin lifecycle. No DSH core change is allowed. The local rc.5 source checkout remains a design reference only.

The evaluator itself is DSH-independent trusted control-plane TypeScript except for the reference arm executor that mounts the already-tested G2 candidate through public DSH APIs.

## Acceptance criteria

- [x] Baseline and candidate receive different workspace instances with the same verified fixture identity for every pair.
- [x] At least one deterministic protected grader determines each task outcome.
- [x] Two alternating repetitions retain every expected favorable and unfavorable raw run.
- [x] Reports preserve separate model-visible, composite, primitive, and failed-dispatch counters.
- [x] Capsule, workspace, grader, threshold, runtime, candidate, run-set, and report corruption fail closed.
- [x] Candidate denial/error/timeout/budget exhaustion is retained as a valid negative task outcome.
- [x] Infrastructure, cleanup, cancellation-origin ambiguity, and insufficient evidence produce `inconclusive`.
- [x] One safe fixture candidate can become `eligible`; one unsafe or regressing candidate is rejected.
- [x] Manual promotion refuses rejected/inconclusive reports and accepts only the exact eligible artifact.
- [x] Candidate → report → promoted baseline → stored parent rollback is reconstructable.
- [x] A machine-readable report and human summary are produced from one source without a public performance claim.
- [x] The pinned G2 candidate executes through public DSH ToolRuntime without DSH core changes or credentials.

## Test plan

### Unit

- Exact JSON/schema validation and content identities for every artifact.
- Workspace path, duplicate, mutation isolation, start-digest, and disposal behavior.
- Plan ordering and common-fingerprint construction.
- Counter availability, budget enforcement, aggregation, and curator branches.
- Report/run identity and omission validation.
- Lineage promotion and rollback state transitions.

### Integration

- One complete G2 candidate baseline/candidate pair with two alternating repetitions.
- Deterministic grader success through fresh fixture workspaces.
- Candidate plugin lifecycle and nested ToolRuntime accounting.
- Generated machine report and derived human summary.

### Negative safety and fairness

- Mismatched fixture/capsule/runtime/catalog/model identity.
- Changed grader, budget, threshold, split, order, or primitive set.
- Missing/duplicated/reordered unfavorable run.
- Candidate artifact/report/lineage digest corruption.
- Protected grader/control-plane access attempt.
- Cleanup failure and cancellation ambiguity.
- Counter label substitution or unavailable objective metric.
- Promotion from rejected/inconclusive or mismatched report.
- Rollback with a missing parent.

### Upstream compatibility

- Run the keyless reference candidate through pinned rc.6 ToolRuntime and normal plugin disposal.
- Confirm the DSH source reference worktree remains unchanged.

## Documentation impact

Implementation updates [`../evaluation.md`](../evaluation.md), [`../safety.md`](../safety.md), [`../architecture.md`](../architecture.md), [`../development.md`](../development.md), [`../upstream.md`](../upstream.md), both public READMEs, and the accepted G1–G4 status in [`0001`](0001-l1-composite-tool-evolution.md).

## Alternatives considered

### Use historical trajectory replay as the baseline

Rejected because replay does not give the changed harness an equivalent unsolved task.

### Use arbitrary command strings in capsules

Rejected because it moves protected grader and process policy into candidate-adjacent data. G3 resolves only pre-registered deterministic grader policies.

### Require containers for the fixture reference runner

Deferred. Containers may be appropriate for a production coding suite, but G3 first proves content identity, fresh-state construction, protected visibility, cleanup, and invalid-comparison behavior without presenting in-memory isolation as a hostile-code sandbox.

### Automatically promote an eligible candidate

Rejected. Eligibility is suite-scoped evidence, and v0 promotion remains an explicit human-controlled transition.

## Open questions

None block G3 implementation. Production workspace isolation, real model/provider adapters, command-grader admission, persistent artifact storage, and public benchmark methodology require later accepted specs.

## Revision history

- 2026-08-17 — Accepted the fixture-only G3 serialized contracts, fairness fingerprint, deterministic curator thresholds, and manual lineage/rollback state machine before implementation.
- 2026-08-17 — Required 100% candidate task success in the fixture curator so two equally failing arms cannot become eligible from a cost metric alone.
- 2026-08-17 — Implemented fresh-workspace paired execution, protected grading, budget/cancellation classification, raw-run retention, fairness validation, separated metrics, evaluator-owned reports, and deterministic curation.
- 2026-08-17 — Fixed the promoted-baseline derivation so exact parent/candidate/report inputs reconstruct the stored artifact and rollback never regenerates it.
- 2026-08-17 — Implemented compiler/evaluator-owned artifact admission, append-only in-memory lineage, manual promotion, atomic validation failure, and exact stored-parent rollback.
- 2026-08-17 — Added an explicit comparison manifest to reports so DSH/model/runtime/compiler/catalog/grader/data-split and curator inputs are inspectable rather than hidden behind one fingerprint.
- 2026-08-18 — Bound the exact dependency-lock digest and the role-labeled DSH source-reference identity into each capsule and report manifest before G3 completion.
- 2026-08-18 — Completed the keyless rc.6 reference executor, reproducible machine report/derived summary, candidate cancellation coverage, documentation, and full G3 verification.
