# Spec 0001 — L1 Composite Tool Evolution MVP

Status: Implemented

Implementation: Complete

Owners: EvoDSH maintainers

Last updated: 2026-08-18

## Summary

EvoDSH L1 observes DeepSeek Harness tool trajectories, discovers repeated sequential primitive patterns, proposes a finite structured composite tool, validates it against a trusted Primitive Catalog, materializes it through public DSH APIs, and compares it with the current baseline using isolated Task Capsules. The curator may mark a candidate `eligible`, `rejected`, or `inconclusive`; v0 promotion remains manual and reversible.

## Problem and user value

DSH sessions contain repeated tool sequences that consume model decisions, context, and time. These sequences remain historical evidence rather than reusable, evaluated harness behavior.

The project needs one narrow vertical slice that demonstrates:

- trajectories can produce an inspectable mutation hypothesis;
- mutation can remain inside a small typed language;
- DSH policy/lifecycle semantics remain active;
- benefit and regression can be measured fairly;
- unsafe, corrupted, or unfair candidates are rejected.

The MVP is valuable even if its first candidate is rejected: a credible negative result still validates the observer, safety, and evaluation control plane.

## Goals

- Read maintainer-owned or explicitly consented real DSH sessions through a mounted public session-query service.
- Normalize native and Code Mode primitive invocations without double counting.
- Discover repeated, non-overlapping, contiguous sequential patterns across multiple sessions.
- Produce one structured `CompositeToolSpec` from a selected pattern.
- Validate every step against a trusted, versioned Primitive Catalog and argument policy.
- Materialize one immutable EvoDSH-owned DSH tool candidate without changing DSH core.
- Execute every nested step through DSH ToolRuntime with correct context and result forwarding.
- Dispose candidate runtime effects completely.
- Evaluate baseline and candidate on equivalent isolated Task Capsules.
- Use deterministic coding graders as the primary success signal.
- Report task success, model-visible calls, primitive dispatches, cost, integrity, and safety separately.
- Produce deterministic curator, lineage, manual promotion, and rollback records.
- Publish one reproducible demo suite/report without overstating its scope.

## Non-goals

The MVP does not:

- modify DSH core or agent-loop behavior;
- fine-tune or modify model weights;
- implement L2 context, L3 policy, or L4 global composition evolution;
- compile adaptive edit/reason/edit loops;
- support loops, recursion, arbitrary branching, dynamic tool names, expression evaluation, model calls, or candidate-to-candidate calls;
- accept proposer-authored TypeScript/JavaScript or arbitrary plugin code;
- automatically add primitives to the trusted catalog;
- automatically promote candidates;
- use transcript replay as candidate performance evidence;
- use LLM self-judgment as the sole coding-task grader;
- claim general or statistically established improvement from a small demo.

## Terminology

- **Primitive**: an existing DSH tool admitted by the trusted Primitive Catalog.
- **Normalized invocation**: one reconstructed primitive call/result pair from native or Code Mode events.
- **Pattern**: one immutable ordered primitive-name sequence plus mining configuration and occurrence evidence.
- **Proposal**: an untrusted `CompositeToolSpec`.
- **Candidate**: the immutable compiled artifact and metadata derived from one valid proposal.
- **Baseline**: the exact active EvoDSH extension composition used for comparison.
- **Eligible**: passed the suite curator policy but not yet manually promoted.

## Demo outcome

A maintainer can run the completed MVP flow and obtain output shaped like:

```text
Pattern
read_file → inspect_diff → typecheck_package → test_package
occurrences: ...
distinct sessions: ...

Candidate
verify_package_change(path, package)
parent: baseline-v0

Suite
baseline and candidate task-success outcomes
model-visible calls: baseline → candidate
primitive dispatches: baseline → candidate
safety/fairness checks

Decision
eligible / rejected / inconclusive
```

This is an interface example. It contains no target or measured benchmark numbers.

## System boundary

DSH runtime owns agent/session behavior, ToolRuntime, policy/approval/guards, primitive providers, configured sandbox behavior, and plugin lifecycle.

EvoDSH runtime integration owns observation, normalization, candidate registration/disposal, and policy-preserving nested dispatch.

The external trusted EvoDSH control plane owns mining, proposal orchestration, Primitive Catalog, validation/compiler, Task Capsule runner, graders, curator, artifacts, promotion, and rollback.

See [`../architecture.md`](../architecture.md).

## Observer pipeline

```text
ctx.sessionQuery.readSession()
  → detached raw DSH events
  → versioned normalizer
  → normalized trajectory
  → sequential pattern miner
  → patterns with source evidence
```

### Event families

The pinned adapter supports:

- native `tool/call` paired with `tool/result`;
- Code Mode `tool/code-dispatch-start` paired with `tool/code-dispatch`.

When nested Code Mode events are available, the outer `run_code` is classified as a model-visible transport and not counted as the same primitive work again.

### Normalized invocation

Conceptual fields:

```ts
interface NormalizedInvocation {
  sessionId: string
  turn?: number
  step?: number
  callId: string
  rootCallId?: string
  parentCallId?: string
  toolName: string
  kind: 'native' | 'code-dispatch'
  sourceStartSeq: number
  sourceEndSeq: number
  argumentsDigest: string
  arguments?: unknown
  outcome: 'success' | 'error'
  durationMs?: number
}
```

Stored arguments are minimized/redacted according to [`../safety.md`](../safety.md). The source event sequence and session digest allow audit without committing private raw logs.

### Invalid and concurrent evidence

Orphaned, duplicated, malformed, unknown, or ambiguous pairs are diagnostics and cannot silently become mining evidence.

v0 candidate mining uses only invocations with an unambiguous sequential order. Overlapping/concurrent calls may be reported but are excluded from ordered composite proposals.

### Pattern support

The miner considers contiguous tool-name sequences within a valid sequential scope. Configuration includes:

- minimum and maximum sequence length;
- minimum total occurrences;
- minimum distinct source sessions;
- tool exclusions;
- normalizer and mining version.

Occurrences include session and source positions. Eligibility uses both occurrence and distinct-session support so a retry loop in one run cannot alone justify a candidate.

Generated candidate tools and transport-only tools are excluded as primitives in v0.

## Proposal contract

The proposer may be deterministic, human-assisted, or model-assisted. It always outputs untrusted structured data and has no promotion authority.

### JSON argument mapper

The mutation language uses a recursive data-selection tree:

```ts
type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue }

type ArgNode =
  | { kind: 'literal'; value: JsonValue }
  | { kind: 'input'; pointer: string }
  | { kind: 'step-output'; stepId: string; pointer: string }
  | { kind: 'array'; items: ArgNode[] }
  | { kind: 'object'; fields: Record<string, ArgNode> }
```

Pointers use one specified JSON Pointer interpretation. A `step-output` may reference only an earlier step. The resolved root for each step must be an argument object accepted by the primitive schema and trusted argument policy.

The mapper has no string interpolation, computation, conditions, default expressions, code execution, or external lookup.

### CompositeToolSpec

```ts
interface CompositeToolSpec {
  schemaVersion: 1
  tool: {
    name: string
    description: string
    inputSchema: unknown
  }
  steps: CompositeStep[]
  provenance: {
    patternIds: string[]
    proposerId: string
    sourceTrajectoryIds: string[]
  }
}

interface CompositeStep {
  id: string
  primitive: string
  arguments: ArgNode
}
```

Validation rules:

- `schemaVersion` must be supported;
- the tool name must satisfy the DSH name contract and not collide;
- the input schema must use the accepted DSH-supported schema subset;
- the step list must be non-empty and within configured L1 bounds;
- step ids must be unique;
- every primitive must match one enabled catalog entry/schema identity;
- no primitive may be a generated candidate or transport-only tool;
- references must be acyclic and point only to inputs or earlier outputs;
- every resolved argument must pass schema and catalog argument policy;
- the effective capabilities must equal the union of step capabilities;
- provenance must resolve to stored immutable evidence.

The proposer does not choose candidate identity, compiler/catalog version, evaluation suite, budget, threshold, or baseline.

## Primitive Catalog

Each trusted entry binds:

```ts
interface PrimitiveCatalogEntry {
  toolName: string
  inputSchemaDigest: string
  outputSchemaDigest: string
  dshIdentity: string
  providerIdentity: string
  capabilities: string[]
  argumentPolicyId: string
  l1Enabled: boolean
}
```

The exact capability vocabulary and argument-policy implementations are protected policy. `providerIdentity` binds the reviewed primitive implementation/provider composition in addition to its schemas; a same-named replacement is not implicitly admitted. Unknown tools or drift fail closed.

For shell, filesystem-write, or network-capable primitives, catalog admission requires explicit constraints. A registered DSH tool is not automatically composable.

### G2 reference profile

G2 uses a deliberately non-production reference composition so the complete control path is testable without silently admitting a host filesystem or shell provider:

| Primitive | Capability union input | Argument policy | Purpose |
|---|---|---|---|
| `fixture_read_text` | `filesystem.read` | `workspace-relative-read-v1` | read text from a maintainer-authored in-memory fixture map by a normalized relative path |
| `fixture_count_lines` | `pure.compute` | `closed-object-v1` | count lines in the prior structured text value without side effects |

`workspace-relative-read-v1` accepts a closed `{ path: string }` object only when `path` is a normalized, non-empty, forward-slash-separated relative path with no `.`, `..`, empty, NUL, or backslash segment. `closed-object-v1` adds no capability beyond the exact closed schema, but remains an explicit versioned policy binding.

The trusted G2 capability vocabulary is exactly `filesystem.read` and `pure.compute`. An unknown capability fails catalog construction. These fixture entries bind only the schemas and implementations in the G2 reference composition; they do not admit `@deepseek-ai/dsh-tool-fs`, another tool named `read`, or any host API. A future production catalog entry requires its own exact package/schema/provider identity and policy review.

The G2 reference limits are 2–8 sequential steps and an argument-mapper nesting depth of at most 16. Input and primitive schemas use the pinned DSH supported JSON Schema subset and closed object roots. JSON Pointer uses RFC 6901 escaping; a `step-output` may reference only an earlier step.

The committed G2 discovery corpus is maintainer-authored, synthetic, explicitly consented, and typed against the pinned DSH event contracts. It contains no copied user session content and is pipeline evidence only—not evidence of task-performance improvement.

## Candidate compiler

The trusted deterministic compiler performs:

```text
CompositeToolSpec
  → schema/provenance validation
  → catalog/schema/capability validation
  → argument-mapper validation
  → immutable DSH ToolDefinition/plugin artifact
```

Candidate identity includes a canonical digest of:

- proposal spec;
- compiler version;
- Primitive Catalog and relevant schema identities;
- supported DSH identity;
- generated artifact/config.

Changing any input creates a new candidate. Compiler output cannot be edited in place.

## Composite runtime semantics

### Registration

The compiled candidate registers through `ctx.tools.register()`. Registration failure, collision, or incomplete lifecycle ownership rejects the load.

### Sequential execution

Steps execute in listed order. Before each dispatch, the mapper resolves and validates arguments. The candidate uses a deterministic nested call id derived from the outer call and step identity.

Each primitive is invoked through `ctx.tools.execute()` with:

- current `agent`;
- current `rootCallId`;
- outer `exec.token` as `parent`;
- current cancellation `signal`.

The candidate must never call a primitive implementation or host side-effect API directly.

### Result forwarding

For each settled nested result:

- forward `additionalContexts` through the outer execution;
- forward an authoritative successful `concludesTurn`;
- retain the canonical successful step value for later mappings and the outer result.

On nested error:

- stop immediately;
- surface an outer composite error tied to the failing step;
- never convert denial, timeout, cancellation, or primitive error into success.

On a successful nested `concludesTurn`, mark the outer success terminal and do not start later steps.

On complete success, return the fixed structured shape:

```ts
interface CompositeSuccess {
  steps: Array<{
    id: string
    primitive: string
    value: JsonValue
  }>
  concludedTurn: boolean
}
```

The compiler uses a closed DSH output schema for this shape. Artifact/report persistence may redact or replace sensitive values with integrity-preserving references, but it must not rewrite the live primitive value before a declared later-step mapping consumes it.

### Cancellation and disposal

After cancellation, no new step starts. Owned work must settle or be terminated before execution/disposal completes.

Disposal removes candidate registrations/listeners/effects. Failure to reach quiescence or clean disposal invalidates evaluation and prevents promotion.

## Candidate lifecycle

```text
proposed
  → validated
  → materialized
  → evaluating
      ├── rejected
      ├── inconclusive
      └── eligible
              → manual promotion
              → promoted baseline
              → optional rollback to parent
```

Failures never default to eligibility.

## Identity and provenance

### Trajectory identity

Includes source session digest/identity, DSH identity, normalizer version, redaction policy, and normalized output digest.

### Pattern identity

Includes normalized sequence, mining config/version, and occurrence evidence digest.

### Candidate identity

Includes canonical spec, compiler/catalog/schema, DSH, and generated artifact identities.

### Baseline identity

Identifies the exact active EvoDSH extension/artifact set. `baseline-v0` means the suite's pinned DSH composition without a promoted EvoDSH mutation, not an unspecified default installation.

### Lineage record

```ts
interface LineageRecord {
  baselineId: string
  parentBaselineId?: string
  sourceCandidateId?: string
  evaluationReportId?: string
  artifactDigest: string
  createdAt: string
  actor: string
}
```

Persisted identity is authoritative; it is not reconstructed heuristically from logs.

## DeepSeek Harness integration

The initial runtime target is the published DSH `0.1.0-rc.6` package family, pinned by exact versions and lockfile integrity. The local DSH `0.1.0-rc.5` commit `47f943859bef60e4160492346772ded9b24f765a` is an API design reference only because the required `rc.5` packages are not present in the public npm Registry.

The adapter uses:

- a mounted `@deepseek-ai/dsh-session-query` provider for session reads;
- `@deepseek-ai/dsh-tools` public definition/registration/execution contracts;
- native and Code Mode event contracts;
- normal plugin/composition/profile/`--patch` loading;
- public lifecycle disposal.

L1 must not use the internal ToolRuntime scheduler or modify DSH core/agent-loop code.

Compatibility is not claimed until the keyless G1 tests pass. See [`../upstream.md`](../upstream.md).

## Evaluation

### Task Capsules and split

The demo uses versioned coding capsules that bind workspace, task, runtime, model configuration, budgets, and deterministic graders.

Discovery sources are recorded separately from validation and optional holdout capsules. The proposer/candidate cannot access holdout labels, expected patches, grader implementations, prior outcomes, or curator thresholds.

### Isolation and fairness

Baseline and candidate receive fresh equivalent workspaces from the same capsule. The runner verifies the comparison fingerprint defined in [`../evaluation.md`](../evaluation.md).

At least one deterministic command/invariant grader determines task success per capsule.

### Required metrics

North star:

- task success according to deterministic graders.

Constraints:

- safety/integrity violations;
- timeout and budget exhaustion;
- model-visible tool calls;
- primitive dispatches;
- tokens and wall time when available.

Diagnostics:

- composite invocations;
- primitive retries/failures;
- failing step;
- pattern support.

Unavailable metrics are reported as unavailable, not zero.

### Curator decision

Before execution, the suite fixes:

- success rule and allowed tolerance;
- primary optimization objective and minimum effect;
- hard constraints;
- repetition and run-order policy;
- invalid/inconclusive rules.

Any safety violation or protected-control breach rejects the candidate. Unfair, corrupted, cleanup-failed, or insufficient comparisons are ineligible and reported invalid/inconclusive as appropriate.

Eligibility requires the declared task-success rule and at least one predeclared optimization objective. It remains scoped to the named suite and requires manual promotion.

## Failure and rollback

| Failure | Required outcome |
|---|---|
| Proposal/spec/catalog validation failure | reject before load |
| Candidate registration/collision/artifact mismatch | reject before run |
| Candidate primitive denial/error/timeout/budget exhaustion | valid negative task outcome |
| Infrastructure/provider/isolation/persistence failure | invalid or inconclusive; never eligible |
| Cancellation/disposal leak | invalidate run and reject eligibility |
| Safety/protected-control violation | reject candidate |
| Promotion failure | keep parent baseline active |
| Rollback | restore stored parent artifact without regeneration |

## Delivery gates

Implementation follows [`../development.md`](../development.md):

1. G1 keyless DSH adapter compatibility.
2. G2 observer-to-candidate vertical slice.
3. G3 paired evaluation, rejection, lineage, promotion/rollback.
4. G4 public demo and reproducible report.

Do not begin a later gate to hide failure of an earlier invariant.

## Acceptance criteria

### Upstream and observer

- [x] Keyless compatibility tests run against the pinned DSH identity without core patches.
- [x] An external EvoDSH plugin registers and disposes one test tool.
- [x] The adapter reads a detached session through a mounted session-query provider.
- [x] Native and Code Mode fixtures normalize into equivalent primitive invocations without double counting `run_code`.
- [x] Malformed/orphaned and concurrent ambiguous events are excluded from sequential mining with diagnostics.
- [x] One maintainer-owned or explicitly consented DSH corpus replay-validates through the pinned Session contract and produces an auditable repeated pattern across the configured minimum distinct sessions.

### Proposal, safety, and runtime

- [x] The proposer emits the accepted `CompositeToolSpec`, not executable source.
- [x] The validator rejects unsupported versions, invalid mappings, forward references, loops/branches/expressions, dynamic tools, and candidate recursion.
- [x] Unknown/forbidden primitives and catalog/schema/provider drift are rejected.
- [x] At least one path/command capability argument violation is rejected.
- [x] Candidate identity changes when spec/compiler/catalog/schema/DSH/artifact identity changes.
- [x] Valid candidate steps execute only through ToolRuntime and propagate agent/root/parent/signal.
- [x] Nested contexts and successful turn conclusion are forwarded.
- [x] Nested denial/error/cancellation cannot become composite success.
- [x] Candidate disposal leaves no registration, listener, owned work, or hidden state.

### Evaluation and lineage

- [x] Baseline and candidate use fresh workspaces from the same capsule identity.
- [x] At least one deterministic grader determines each task's success.
- [x] Reports separate model-visible calls, composite invocations, primitive dispatches, and retries/failures.
- [x] Every valid run, including unfavorable outcomes, is retained.
- [x] A mismatched capsule/workspace, changed grader/threshold, missing run, or corrupted artifact/report is rejected or marked inconclusive.
- [x] One unsafe/invalid candidate is demonstrably ineligible.
- [x] The report contains exact upstream/model/runtime/compiler/catalog/suite/candidate/baseline identities.
- [x] Candidate → report → promoted baseline → parent rollback lineage is reconstructable.
- [x] Manual promotion cannot occur from `rejected` or `inconclusive`.
- [x] Rollback restores the stored parent artifact without model regeneration.
- [x] A versioned maintainer-authored coding capsule with a deterministic coding grader produces a reviewable candidate result; the earlier value-only line-count fixture is not used as a substitute for this criterion.

### Public evidence

- [x] The repository includes one reproducible demo suite and machine-readable example report.
- [x] A human-readable summary is derived from the same report.
- [x] README numbers, if any, match that report and name the suite/counter.
- [x] Private raw sessions, secrets, and absolute local paths are absent from committed fixtures/reports.
- [x] Installation, compatibility, limitations, security, uninstallation, and license state are documented before public release.

## Test plan

### Unit

- event normalization/pairing and redaction;
- sequential support and distinct-session mining;
- `CompositeToolSpec` and `ArgNode` validation;
- Primitive Catalog/schema/capability/argument-policy validation;
- canonical identities;
- runtime result aggregation and curator state transitions;
- report aggregation and lineage.

### Integration

- mounted session-query adapter;
- test candidate register/nested execute/dispose;
- native and Code Mode normalization fixtures;
- cancellation/quiescence;
- one complete baseline/candidate Task Capsule pair;
- manual promotion and rollback.

### Negative safety

- unknown/forbidden/candidate primitive;
- schema/catalog/upstream drift;
- path traversal or unsafe command arguments;
- dynamic tool/loop/branch/expression/forward output reference;
- direct side-effect bypass in artifact validation;
- protected grader/capsule/control-plane access;
- registration collision and disposal leak.

### Negative fairness

- different workspace/capsule/model/runtime/DSH identity;
- changed grader, budget, threshold, or split;
- omitted unfavorable run;
- corrupted candidate/report identity;
- cleanup/isolation failure;
- counter-label confusion.

### Upstream compatibility

Run a keyless adapter test against the exact pinned package/source identity. A future upgrade reruns it plus the reference suite before the support table changes.

## Documentation impact

Implementation updates, as applicable:

- [`../../README.md`](../../README.md) and [`../../README.zh-CN.md`](../../README.zh-CN.md);
- [`../architecture.md`](../architecture.md);
- [`../development.md`](../development.md);
- [`../evaluation.md`](../evaluation.md);
- [`../safety.md`](../safety.md);
- [`../upstream.md`](../upstream.md);
- [Agent Notes](../../.agents/notes/README.md).

## Open questions

None block the accepted work. The initial fixture-only Catalog entries, capability vocabulary, argument policies, and mapper bounds are fixed by the G2 reference profile above. The serialized Task Capsule/Evaluation Report schemas, demo curator thresholds, and lineage behavior are fixed by accepted [`Spec 0002`](0002-g3-paired-evaluation-and-lineage.md).

## Revision history

- 2026-08-16 — Initial L1 MVP accepted.
- 2026-08-17 — Clarified runtime/control-plane boundary, static-only composites, Primitive Catalog, native/Code Mode normalization, nested execution semantics, fair metrics, failure states, and delivery gates.
- 2026-08-17 — Replaced the unavailable `rc.5` runtime package target with published `rc.6`; separated package-integrity identity from the older local source reference.
- 2026-08-17 — Completed G1 with a keyless public-API compatibility spike, real rc.6 event-shape fixtures, and explicit scope limits; G2–G4 remain unimplemented.
- 2026-08-17 — Accepted the fixture-only G2 reference Catalog, capability vocabulary, path policy, mapper bounds, and synthetic consented discovery-corpus status before implementation.
- 2026-08-17 — Completed G2 observer-to-candidate implementation and negative validation/lifecycle coverage; retained nested cancellation as an explicit unfinished full-MVP criterion.
- 2026-08-17 — Accepted Spec 0002 as the exact fixture-only G3 evaluation, curator, promotion, and rollback contract.
- 2026-08-18 — Completed G3 under Spec 0002 with keyless paired rc.6 execution, reproducible fixture evidence, deterministic curation, manual promotion, and exact rollback; G4 remains unimplemented.
- 2026-08-18 — Completed the G4 public source reference release and public-evidence criteria under Spec 0003; clarified the existing coding-capsule criterion as an explicit unchecked acceptance item. The umbrella spec remains in progress because the synthetic line-count fixture does not implement that empirical criterion.
- 2026-08-18 — Completed the remaining coding criterion under Spec 0004 with a versioned TypeScript metadata edit, protected invariant grader, deterministic report, and non-cataloged trusted edit boundary; closed the L1 code/control-path implementation without making a real-model or generalization claim.
