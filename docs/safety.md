# Evolution safety

This document owns EvoDSH's trust domains, mutation boundaries, capability rules, candidate isolation, protected controls, and fail-closed behavior.

EvoDSH treats evolution as controlled mutation, not unrestricted self-modification. A proposer or candidate is never trusted to decide that it is safe or should be promoted.

## Threat model

The v0 safety model protects against:

- malformed, over-broad, or adversarial proposer output;
- accidental capability escalation through composition;
- bypass of DSH ToolRuntime policy or configured primitive providers;
- tool/schema drift between proposal and execution;
- candidate access to benchmark answers, graders, thresholds, credentials, or lineage state;
- baseline/candidate environment contamination;
- runtime leaks after cancellation or disposal;
- fabricated, selectively retained, or unfair evaluation evidence;
- sensitive session content being copied into committed artifacts.

It does not claim that an in-process candidate plugin is a malicious-code security boundary. v0 avoids arbitrary candidate code and relies on isolated evaluation environments plus trusted compilation.

## Trust domains

```text
Untrusted mutation domain
  proposer output
  CompositeToolSpec
  candidate artifact/config
  candidate runtime outputs

Trusted DSH runtime domain
  ToolRuntime and registered policy/guards
  configured approval and primitive providers
  session/runtime lifecycle

Trusted EvoDSH control domain
  Primitive Catalog and argument policies
  validator and deterministic compiler
  Task Capsules, runners, budgets and graders
  curator and promotion thresholds
  artifact identities, lineage and rollback
  redaction and report generation
```

Candidates receive only the minimum data and runtime capabilities required by a Task Capsule. They do not receive object references or filesystem access to control-plane implementation/state.

## v0 allowed mutation surface

The accepted L1 MVP may create one EvoDSH-owned composite tool from a bounded sequence of explicitly cataloged DSH primitives.

A candidate may define:

- unique candidate and tool metadata;
- typed model-facing input schema;
- finite ordered primitive steps;
- declarative argument mapping from inputs, literals, and prior structured step outputs;
- structured successful result aggregation;
- proposal provenance.

The exact mutation language is owned by [`specs/0001-l1-composite-tool-evolution.md`](specs/0001-l1-composite-tool-evolution.md).

## v0 forbidden mutation surface

Candidates must not:

- modify DSH core, agent loop, packages, source checkout, or runtime loader;
- invoke another generated candidate or recurse;
- contain arbitrary TypeScript/JavaScript, imports, eval, shell implementation, model calls, loops, or dynamic tool selection;
- directly access host filesystem, subprocess, network, environment variables, credentials, or production services;
- add or modify Primitive Catalog entries or argument policies;
- modify context representation or profile-wide composition;
- modify Task Capsules, discovery/validation splits, graders, budgets, thresholds, reports, or raw outcomes;
- modify evaluator, curator, applier, lineage, rollback, redaction, approval, guard, sandbox, or credential behavior;
- choose its own baseline, suite, acceptance policy, or retained runs;
- automatically promote itself.

An implementation convenience does not create an exception.

## Primitive Catalog

The trusted Primitive Catalog is the static admission boundary between a DSH tool and an L1-composable primitive.

Each entry binds:

- exact tool name;
- input/output schema digest;
- supported DSH identity;
- reviewed provider/implementation identity;
- capability classes;
- argument-policy identifier and version;
- whether L1 composition is enabled.

Example capability classes may include:

- `filesystem.read`;
- `filesystem.write`;
- `process.execute`;
- `network.read`;
- `network.write`;
- `credential.read`;
- `user.interaction`;
- `session.mutate`.

The vocabulary is versioned trusted policy, not candidate data.

The initial G2 reference vocabulary and fixture-only catalog are defined in [Spec 0001](specs/0001-l1-composite-tool-evolution.md#g2-reference-profile). The reference `fixture_read_text` implementation reads only a closed in-memory map even though its capability is conservatively labeled `filesystem.read`; this does not authorize host filesystem access or establish a production catalog entry for another similarly named tool.

G2 tests fail closed on unknown capabilities and policies, unknown/candidate primitives, schema or provider drift, constant and runtime path traversal, forward output references, expression/dynamic-tool/loop shapes, forged validator output, late registration collision, primitive failure, and candidate disposal. These tests establish the reference mutation boundary; they do not establish production isolation or replace the G3 evaluation controls.

### Coding-fixture edit boundary

The Spec 0004 coding profile adds `fixture_replace_text` only to the trusted evaluation runtime. It is deliberately absent from the G2/L1 Primitive Catalog, so the proposer, validator, and compiler cannot place it inside a candidate. Its existence in a Task Capsule does not authorize a production write capability or a future Catalog entry.

The primitive accepts only a closed `{ path, search, replacement }` object, validates the path against the normalized workspace-relative boundary, requires a pre-existing in-memory file and a non-empty literal search with exactly one occurrence, and completes all checks before writing. It cannot add a file, reach the host filesystem, run code, start a process, use network access, or receive grader state. Absolute/traversal paths and zero, multiple, or overlapping matches fail without mutation.

The protected grader separately checks the complete post-run file set, recomputed source invariant, exact metadata contents, and exact actor-result shape. Tests also reject an attempted candidate composition of the edit primitive and stale/malformed coding artifacts. This closes one coding control path; it does not turn a trusted in-memory edit helper into a malicious-code sandbox.

Spec 0005 repeats this boundary across three content-bound workspaces. The holdout split is protected suite/report metadata: candidate execution receives a minimal task view without split, grader, expected count, prior outcome, or report fields. The holdout fixture is committed after evaluation and is therefore reproducible public evidence, not a permanently secret security boundary.

### Unknown and changed tools

Reject a candidate when:

- a tool has no catalog entry;
- the registered schema does not match the entry;
- the upstream identity is unsupported;
- a capability or argument policy is absent/ambiguous;
- the primitive is another candidate or a transport-only tool;
- a required runtime policy/provider is missing.

Do not infer safety from a tool name, description, JSON schema, previous successful run, or model explanation.

## Permission monotonicity

The composite's declared effective capabilities are the union of its primitive capabilities:

```text
composite_capabilities = union(step_primitive_capabilities)
```

Composition cannot weaken primitive approval, guard, sandbox-provider, timeout, or argument restrictions.

This union is necessary but not sufficient. The candidate must also pass each primitive's trusted argument policy for every resolved argument.

If the proof is unknown, reject the candidate.

## Argument safety

The v0 argument mapper only selects and assembles JSON data. It cannot evaluate expressions or execute transformations.

Trusted argument policies constrain dangerous primitives. Examples:

- paths remain inside the Task Capsule workspace;
- write targets are explicitly allowed by the task;
- shell commands use fixed reviewed command templates;
- untrusted model input is not interpolated into a shell command without a reviewed safe mechanism;
- network destinations and methods are allowlisted;
- credential-bearing parameters are forbidden for v0 unless a later spec defines them.

A type-correct argument can still be unsafe. JSON schema validation does not replace argument policy.

## ToolRuntime non-bypass rule

Every composite step must invoke its primitive through DSH ToolRuntime.

Forbidden examples include:

- importing `node:child_process` instead of dispatching the cataloged shell primitive;
- using raw filesystem APIs instead of a cataloged DSH filesystem tool;
- calling a primitive implementation function directly;
- constructing network requests outside a cataloged DSH tool/provider;
- swallowing a ToolRuntime denial and returning success.

Nested execution propagates agent, parent/root call identity, cancellation, deferred contexts, and turn-conclusion semantics as defined in [`upstream.md`](upstream.md).

This rule preserves the configured DSH policy path. It does not claim that ToolRuntime supplies a universal sandbox; primitive/provider configuration remains authoritative.

## Candidate compiler and artifact integrity

The compiler is trusted and deterministic for a given input identity. Before loading a candidate, verify:

1. the serialized spec validates against the accepted mutation language;
2. the candidate id matches the canonical spec and compiler/catalog/upstream identities;
3. every primitive/schema/catalog binding matches;
4. every argument mapping is finite and resolvable;
5. no forbidden capability or control reference exists;
6. generated files/config match their recorded digest;
7. runtime registration has an owner and disposer.

Generated source is not trusted merely because a trusted compiler emitted it. Evaluation still runs it in an isolated environment appropriate to the Task Capsule.

## Runtime lifecycle

A candidate must:

- register under a non-colliding name;
- create deterministic nested call identities;
- forward cancellation to every owned primitive dispatch;
- stop starting work after cancellation;
- wait for already-owned work to settle or be terminated before disposal;
- forward nested contexts/conclusion semantics without fabrication;
- unregister all tools/listeners/effects on disposal;
- leave no hidden global state for the next run.

Lifecycle or quiescence failure makes the run invalid and the candidate ineligible.

## Evaluation isolation

Baseline and candidate receive fresh environments constructed from the same Task Capsule identity.

Isolation must prevent:

- baseline filesystem changes reaching the candidate;
- candidate changes reaching later baseline or candidate runs;
- candidate reads of grader implementation, expected patches, holdout labels, reports, or prior raw outcomes;
- access to unrelated repositories, user state, host secrets, or production credentials;
- candidate writes to the trusted artifact store except through a narrow runner-owned result channel.

Containers are one possible mechanism, not the contract itself. The contract is equivalent isolated starting state and restricted control-plane visibility.

The accepted G3, L1 coding, and G5 multi-capsule profiles use a fresh content-verified in-memory workspace per run and deterministic fixture actors. This establishes logical starting-state equivalence and protected-control separation for the bounded fixture candidate; it is not a malicious-code sandbox or authorization for production host filesystem/process access. See [`Spec 0002`](specs/0002-g3-paired-evaluation-and-lineage.md), [`Spec 0004`](specs/0004-l1-coding-capsule-closure.md), and [`Spec 0005`](specs/0005-l1-multicapsule-coding-evaluation.md).

## Credential and network policy

The implemented G4 reference demo requires no model provider or maintainer production credential. A future real-model run may require a separately scoped provider credential only under an accepted spec; the candidate and committed artifacts must never receive it.

Task Capsules must not inherit the maintainer shell environment wholesale. Credentials, if a future accepted spec permits them, must be scoped, short-lived where possible, non-production, and absent from candidate/report artifacts.

Network access is denied by default for candidate tasks unless the capsule and Primitive Catalog explicitly allow a bounded dependency. Baseline and candidate must receive equivalent access.

## Session and artifact privacy

DSH sessions may contain source code, prompts, paths, credentials, personal data, or proprietary outputs.

Therefore:

- raw sessions are read-only discovery inputs;
- do not commit raw user sessions by default;
- committed fixtures must be synthetic, consented, or reviewed/redacted;
- normalized artifacts store the minimum required arguments/content;
- secrets and local absolute paths are redacted or represented by stable non-secret references;
- reports avoid embedding full tool outputs when digests/locators suffice;
- artifact retention and deletion must be documented before public collection is added.

Redaction happens before content crosses into a shareable artifact. A report is not safe merely because it is machine-readable.

The G4 release check additionally rejects common credential shapes and user-specific absolute paths in public Markdown and every committed reference report/summary. It reports only the pattern class and repository-relative file, not the matched value. This narrow scan is defense in depth, not a complete secret-detection guarantee and not a substitute for source review or credential revocation.

## Protected evaluation controls

The following are immutable for one comparison and outside candidate reach:

- Task Capsule and workspace fixture identity;
- suite membership and discovery/validation/holdout split;
- baseline identity;
- DSH/EvoDSH/model/runtime identities;
- budgets and timeout policy;
- graders and expected invariants;
- primary optimization metric and thresholds;
- raw outcomes and run-retention policy;
- curator decision logic.

Any unexplained change produces an invalid or inconclusive comparison, never candidate eligibility.

G3 distinguishes structurally valid report JSON from evaluator-owned evidence. Parsing a content-bound report does not grant promotion authority; promotion must receive the report object produced by the trusted evaluator in the active control-plane lifecycle, and persistent reloading will require full context revalidation under a later storage contract.

## Promotion policy

v0 uses:

```text
candidate
  → static validation
  → isolated paired evaluation
  → curator decision
  → eligible / rejected / inconclusive
  → manual promotion only when eligible
```

The proposer and candidate cannot serve as the sole grader, threshold owner, curator, or promotion actor.

An `eligible` result is evidence scoped to one suite and configuration. It is not a general safety certification.

The implemented G3 lineage store accepts promotion only when the report is evaluator-owned, the candidate descriptor is derived from a compiler-owned G2 artifact, both identities exactly match the stored eligible evaluation, and the report targets the active baseline. Validation completes before the append-only records and active pointer change; rejected, inconclusive, parsed-only, mismatched, or stale evidence leaves the active baseline unchanged.

The completed reference tests additionally cover candidate cancellation without later-step execution or false success, protected grader/capsule visibility, workspace reuse and cleanup failure, unavailable required metrics, omitted or corrupted runs, artifact/report/lineage tampering, and promotion from non-eligible evidence. These are fail-closed pipeline checks; they do not turn the in-process fixture runtime into a hostile-code sandbox.

## Rollback

Every promoted baseline records:

- previous and next baseline ids;
- candidate/artifact id;
- evaluation report id;
- exact composition/config identity;
- promotion actor and time;
- rollback state when used.

The previous artifact remains retrievable. Rollback must not depend on regenerating code, replaying a model response, or trusting the proposing model.

## Fail closed

Reject or mark inconclusive rather than assume safety when encountering:

- unknown tool/capability/argument policy;
- catalog or schema drift;
- unsupported DSH identity;
- malformed or ambiguous session events;
- candidate/artifact digest mismatch;
- unavailable required guard/provider/sandbox configuration;
- missing grader, corrupted capsule, mismatched workspace, or incomplete run;
- cancellation or disposal leak;
- missing lineage parent;
- evidence of benchmark/control-plane access;
- result/report persistence failure.

Functional success cannot override one of these conditions.

## Required negative tests

The L1 implementation must prove denial of at least:

- forbidden or unknown primitive;
- tool/schema/catalog mismatch;
- path or command argument-policy violation;
- dynamic tool name, loop/branch/arbitrary expression in the spec;
- candidate-to-candidate call or recursion;
- direct side-effect bypass attempt in generated artifact validation;
- capability escalation;
- protected grader/Task Capsule/control-plane access;
- mismatched baseline/candidate starting identity;
- candidate registration collision;
- cancellation/disposal leak;
- corrupted candidate/report/lineage identity.

Snapshot-only assertions do not satisfy these behavioral requirements.

## Future mutation levels

L2/L3/L4 materially expand the attack and regression surface. Each requires a separate accepted spec redefining the mutation language, capability proof, isolation, evaluator strength, promotion policy, and rollback guarantees.

Do not extend L1 incrementally into adaptive arbitrary code while continuing to cite the L1 safety argument.
