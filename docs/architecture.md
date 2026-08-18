# Architecture

This document owns EvoDSH's system boundary, component responsibilities, data flow, and runtime/control-plane split. The active MVP requirements live in [`specs/0001-l1-composite-tool-evolution.md`](specs/0001-l1-composite-tool-evolution.md).

## System boundary

EvoDSH is an independent downstream extension and evolution control layer for DeepSeek Harness (DSH). It is neither a DSH source fork nor a single all-powerful plugin.

```text
┌──────────────────────── DeepSeek Harness runtime ────────────────────────┐
│ Agent loop  Session  ToolRuntime  Policy/Guard  Providers  Plugin life  │
│                                      ↑                                   │
│                  EvoDSH runtime adapter and candidate tools              │
└──────────────────────────────────────┬───────────────────────────────────┘
                                       │ typed observations and artifacts
┌──────────────────────── EvoDSH control plane ────────────────────────────┐
│ Observer → Miner → Proposer → Validator/Compiler → Evaluation → Curator │
│                         Primitive Catalog          Lineage/rollback      │
└──────────────────────────────────────────────────────────────────────────┘
```

DSH remains responsible for agent execution, session semantics, tool dispatch, approval and guard processing, configured providers, sandbox-backed primitive implementations, and plugin lifecycle.

EvoDSH is responsible for trajectory normalization, pattern discovery, bounded mutation proposals, candidate validation/materialization, paired evaluation, curation, provenance, manual promotion, and rollback metadata.

The evaluator, curator, safety policy, Task Capsules, and lineage store run in the trusted control plane. They must not be loaded as candidate-modifiable runtime behavior.

## Trust boundary

```text
Untrusted mutation domain
  proposal output
  CompositeToolSpec
  generated candidate artifact
  candidate runtime result

Trusted control domain
  DSH adapter
  Primitive Catalog
  spec validator and deterministic compiler
  Task Capsules, runners, graders, budgets
  curator and promotion policy
  artifact/provenance store and rollback records
```

Crossing from the mutation domain into the control domain always requires schema validation, identity checks, and policy checks. Candidate output is data, never authority.

See [`safety.md`](safety.md) for the complete protected surface.

## Components

### DSH adapter

The adapter is the only component that should know detailed DSH APIs and event variants. It owns:

- reading sessions through a mounted DSH session-query provider;
- observing live tool results when required;
- normalizing native and Code Mode tool events;
- registering and disposing EvoDSH-owned tools;
- dispatching nested primitive calls through DSH ToolRuntime;
- loading a candidate into an isolated evaluation composition;
- recording the exact supported upstream identity.

EvoDSH domain objects must not import arbitrary DSH internals throughout the repository.

### Observer and normalizer

The observer converts raw DSH events into an immutable EvoDSH trajectory. It must understand both:

- native `tool/call` and `tool/result` pairs;
- Code Mode `tool/code-dispatch-start` and `tool/code-dispatch` pairs.

The outer `run_code` call is a transport when its nested dispatches are available. It must not also be counted as a primitive operation for the same pattern.

Each normalized invocation preserves, where available:

- session, turn, step, call, root-call, and parent-call identity;
- tool name and invocation kind;
- source event sequence positions;
- validated or redacted arguments;
- success/failure outcome and duration;
- upstream and normalizer version.

Malformed, orphaned, ambiguous, or unknown events remain observable as diagnostics but are not silently converted into valid mining evidence.

### Sequence miner

The v0 miner discovers repeated contiguous primitive sequences. It records total occurrences, distinct source sessions, and source positions so a reviewer can inspect the evidence.

Pattern discovery and candidate eligibility are different:

- discovery may surface failed, unknown, or non-allowlisted patterns for diagnosis;
- only a completed sequence composed entirely of Primitive Catalog entries may become an automatic L1 proposal.

Support must include both occurrence count and distinct-session count. A retry loop inside one run must not look like broad evidence.

### Proposer

The proposer turns one selected pattern into a structured `CompositeToolSpec`. It may be deterministic, human-assisted, or model-assisted, but its output is always untrusted.

The proposer cannot emit executable TypeScript, choose its own acceptance threshold, change a Task Capsule, or add a primitive to the catalog.

### Primitive Catalog

The pinned DSH tool definition exposes schemas and execution semantics, but not a static capability manifest sufficient to prove EvoDSH permission monotonicity. EvoDSH therefore owns a trusted, versioned Primitive Catalog.

Each entry binds at least:

- DSH tool name;
- input/output schema identity;
- supported upstream identity;
- declared capability classes;
- trusted argument-policy identity;
- whether the operation is permitted for L1 composition.

Unknown tools, schema drift, missing policies, or ambiguous capabilities fail closed. Candidate code cannot edit the catalog.

### Validator and compiler

The validator accepts only the mutation language defined by the active spec. The deterministic compiler turns a valid spec into an immutable candidate artifact.

Candidate identity covers the canonical spec, compiler version, Primitive Catalog revision, relevant schemas, and supported DSH identity. A change to any of these produces a different candidate identity.

### Evaluation runner and graders

The runner creates equivalent isolated starting environments for baseline and candidate, executes versioned Task Capsules, collects raw results, and invokes trusted graders.

Graders decide task success. Diagnostic metrics do not become promotion criteria unless the suite declared them before evaluation.

### Curator, applier, and lineage store

The curator evaluates a report against a predeclared policy and returns `eligible`, `rejected`, or `inconclusive`. `Eligible` still requires manual promotion in v0.

The applier changes only EvoDSH-owned baseline composition. It records parent identity and preserves a restorable previous artifact. It does not modify DSH core.

## Current G2 implementation slice

The implemented G2 reference slice now connects the observer through candidate materialization:

```text
consented replay-valid DSH logs
  → immutable trajectories and source digests
  → non-overlapping cross-session sequential patterns
  → JSON-only CompositeToolSpec
  → Catalog/schema/provider/policy validation
  → content-bound immutable candidate plugin
  → public ToolRuntime nested execution and lifecycle disposal
```

The miner treats failed, overlapping, excluded, generated-candidate, and transport invocations as sequence boundaries. Pattern evidence retains trajectory/session identity, invocation indexes, source event ranges, and call ids. The validator owns the only compiler-admissible value, so arbitrary proposal data cannot call the compiler directly.

This slice uses the fixture-only profile defined by [Spec 0001](specs/0001-l1-composite-tool-evolution.md#g2-reference-profile). It does not implement evaluation, promotion, production filesystem admission, or performance claims.

## Current G3 implementation

The trusted control plane now has content-bound Task Capsule, suite, baseline/candidate descriptor, comparison-plan, raw-run, and report artifacts. A plan derives deterministic alternating run ordinals and binds the common comparison fingerprint separately from the declared composition difference. Fresh in-memory workspace instances are cloned from one protected fixture identity and become unusable after disposal. Deterministic graders resolve through a protected registry by exact policy id and digest and return only evidence digests. Runner-owned accounting keeps model-visible, composite, primitive, and failed-dispatch counters separate; report construction rejects incomplete or drifted evidence before applying the fixed curator policy.

The control plane also keeps evaluator-owned reports and compiler-owned candidate descriptors distinct from merely parseable JSON. Manual promotion requires both trusted objects and an exact eligible report, appends baseline/transition lineage, and rollback restores the stored parent artifact without regeneration.

The DSH-backed reference executor reconstructs the G2 candidate, mounts ordinary rc.6 ToolRuntime plugins, runs baseline and candidate in two alternating pairs, and records the dependency-lock digest plus the role-labeled local source-reference identity. The machine report is the source for the committed human summary. The in-memory workspace establishes fixture-state isolation for this bounded profile; it is not a hostile-code sandbox or production coding environment.

## Current L1 coding profile

The Spec 0004 profile reuses the same candidate, artifact schemas, paired runner, curator, and public DSH lifecycle for a state-changing fixture task. A trusted evaluation-only exact-replace primitive updates one pre-existing in-memory TypeScript metadata file; it is not part of the Primitive Catalog or candidate artifact. The protected grader independently recomputes the source invariant from the final workspace rather than trusting the actor result.

Baseline and candidate execute equivalent read/count/edit primitive work in fresh workspaces. Their sole controlled composition difference is whether read and count are exposed as two model-visible calls or one composite call. The profile therefore closes the code-level vertical slice without adding arbitrary source generation, host filesystem/process access, or a production sandbox.

Spec 0005 extends that same profile across three capsule/workspace identities without changing the candidate or runtime composition. The plan resolves capsules in declared order, maps each to its content-bound fixture, executes both arms twice, and records validation/holdout splits only in protected suite/report data. The executor continues to receive the minimal task view and cannot read the split, grader, expected count, report, or prior outcomes.

## L1 composite semantics

The v0 mutation language is intentionally not a workflow engine.

A composite candidate is:

- a finite ordered list of Primitive Catalog calls;
- bounded by spec and suite limits;
- parameterized only by typed composite inputs, JSON literals, and direct references to prior structured step outputs;
- fail-fast on the first unsuccessful primitive dispatch;
- free of arbitrary code, imports, model calls, loops, recursion, dynamic tool names, and open-ended branching.

The argument-mapping language performs data selection and assembly only. It does not evaluate expressions or synthesize a new edit from a compiler error. Therefore an adaptive chain such as “edit, typecheck, interpret the error, edit again” is outside L1 even if it appears frequently in sessions.

Composite candidates may not invoke other generated candidates in v0. This prevents recursive capability growth and keeps attribution local.

## Nested execution contract

A composite never implements primitive side effects itself. Every step re-enters DSH ToolRuntime through its public execution API.

For each nested step the adapter propagates:

- calling agent;
- root call identity;
- enclosing execution token as parent;
- cancellation signal;
- a new deterministic nested call identity.

The composite also forwards nested `additionalContexts` and a successful `concludesTurn` signal to its outer execution. It must settle or cancel all owned work before disposal.

This preserves DSH pre-execute policy, approval, monotonic guards, around-dispatch wrappers such as timeout/retry/metrics, post-execute processing, and result observation. Sandbox behavior remains the responsibility of the invoked primitive and its configured provider; EvoDSH must not claim that ToolRuntime itself creates a universal sandbox.

## Data flow

```text
Raw DSH sessions
  → normalized trajectories
  → versioned patterns with evidence
  → untrusted CompositeToolSpec
  → validation against Primitive Catalog
  → immutable candidate artifact
  → paired Task Capsule runs
  → raw outcomes + trusted grader results
  → Evaluation Report
  → curator decision
  → manual promotion or rejection
  → lineage and optional rollback
```

Discovery artifacts and evaluation artifacts are separate. A historical trajectory may justify a hypothesis, but it does not prove that the candidate improves performance.

## Persistence and provenance

Durable artifacts are append-oriented and content-addressed where practical:

| Artifact | Minimum identity inputs |
|---|---|
| Trajectory | source session identity, source digest, normalizer version, DSH identity |
| Pattern | normalized sequence, miner config, source occurrence references |
| Candidate | canonical spec, compiler, catalog/schema and DSH identities |
| Task Capsule | workspace fixture, task, runtime, model, budget and grader identities |
| Evaluation Report | baseline/candidate/suite identities and every raw run outcome |
| Baseline | exact promoted artifact set and parent lineage |

Raw DSH sessions can contain secrets or private source. They are read-only inputs, not repository fixtures by default. Committed fixtures must be synthetic, consented, or redacted according to [`safety.md`](safety.md).

## Counting and attribution

EvoDSH keeps these counters separate:

- **model-visible tool calls**: calls selected directly by the model;
- **composite invocations**: model-visible calls to EvoDSH candidates;
- **primitive dispatches**: all inner operations actually executed;
- **failed/retried dispatches**: operational diagnostic counts.

A composite can reduce model-visible calls while leaving primitive work unchanged. Reports must name the exact counter and must not collapse all of them into “tool calls.”

## Deployment shape

The planned repository may contain multiple packages or processes, but their ownership stays stable:

```text
EvoDSH repository
  DSH runtime integration
    observer/instrumentation plugin
    composite-tool candidate plugin
    adapter and compatibility tests
  trusted control plane
    mining/proposal orchestration
    evaluation runner and graders
    curator, lineage, reports
```

Packaging choices are implementation details. The trust boundary is not.

## v0 invariants

- L1 does not modify DSH core or agent-loop behavior.
- Candidates cannot reach trusted control objects.
- Every side effect goes through an allowlisted DSH primitive and ToolRuntime.
- Every runtime registration has a lifecycle owner and disposer.
- Every evaluation comparison proves equivalent starting conditions.
- Every claim is traceable to a committed or otherwise published evaluation artifact.
- Every promotion is manual and reversible.

## Future evolution levels

L2 context evolution, L3 policy evolution, and L4 composition evolution are roadmap labels only. They must not reuse L1's safety argument or implementation interfaces without dedicated accepted specs.
