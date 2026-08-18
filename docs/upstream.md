# DeepSeek Harness upstream integration

This document owns EvoDSH's DSH dependency identity, public API assumptions, adapter contract, compatibility process, and upstream patch policy.

## Decision

EvoDSH is an **independent downstream extension and evolution control layer** for DeepSeek Harness.

It consists of:

- DSH-runtime plugins/adapters for observation and candidate tools;
- an EvoDSH-controlled external trust domain for evaluation, curation, lineage, promotion, and rollback.

It is not a permanent DSH source fork, and L1 must not modify DSH core.

The rationale is recorded in [Agent Note 0001](../.agents/notes/0001-downstream-extension-and-control-plane.md).

## Initial supported identity

The initial runtime target and design reference are:

| Item | Identity | Current evidence |
|---|---|---|
| Runtime DSH package family | `0.1.0-rc.6` | available from the public npm Registry; lockfile integrity is authoritative |
| `@deepseek-ai/dsh-tools` runtime | `0.1.0-rc.6` | public register/execute/lifecycle surfaces passed G1 |
| `@deepseek-ai/dsh-session-query` runtime | `0.1.0-rc.6` | mounted-provider detached read passed G1 |
| Local API design reference | `0.1.0-rc.5`, commit `47f943859bef60e4160492346772ded9b24f765a` | source inspected; not the runtime artifact identity |
| Runtime compatibility | G1 verified on Node.js `24.19.0` | limited to the public surfaces and event contracts below |

Registry verification on 2026-08-17 found that `0.1.0-rc.5` is not published for the required DSH packages, while `0.1.0-rc.6` is available. The published `rc.6` metadata does not expose a source `gitHead`, and the provided public source checkout remains at `rc.5`. EvoDSH therefore must not claim that the local source commit is byte-equivalent to the tested runtime package.

Record the identities that actually exist:

- exact package versions and lockfile tarball integrity pin runtime dependencies;
- compatibility reports record those package artifacts;
- source commits are recorded separately when used for design inspection or when upstream later publishes a matching revision.

Never document “latest DSH” as a supported target.

### G1 compatibility evidence

On 2026-08-17, `pnpm check` passed with pnpm `11.19.0`, Node.js `24.19.0`, the exact dependency versions in `package.json`, and tarball integrity identities in `pnpm-lock.yaml`. The suite is keyless and covers:

- loading an EvoDSH-owned Cordis plugin and disposing its tool registration;
- nested execution through public `ctx.tools.execute`, including the pre/around/post pipeline, agent/root/parent/signal propagation, nested contexts, successful turn conclusion, and denial preservation;
- mounting a concrete test provider for the public session-query contract and obtaining detached `readSession` results;
- native and Code Mode rc.6 event fixtures typed against the published packages, outer `run_code` de-duplication, redacted argument digests, malformed/orphan/duplicate rejection, and overlap diagnostics.

The verification ran 3 test files and 9 tests. It did not call a model provider, use credentials, modify the local DSH checkout, exercise a real persisted SQLite provider, or validate any DSH version other than the pinned rc.6 package family. Passing G1 is not evidence that the L1 candidate compiler or evaluation pipeline exists.

### G2 runtime evidence

G2 adds a compiled candidate integration test against the same pinned rc.6 ToolRuntime. The candidate registers through an ordinary Cordis plugin, every primitive step re-enters `ctx.tools.execute`, nested context and successful turn-conclusion semantics reach the outer result, primitive/policy failure stops later steps, a late name collision rejects loading, and plugin disposal removes only the candidate registration.

Provider identity remains a trusted composition/fingerprint input because the public ToolDefinition surface exposes schemas but not a provider artifact id. G2 binds that identity in the Catalog and validates it through the trusted primitive resolver; runtime execution additionally rechecks the registered input/output schema digests. G3 includes the Catalog/provider-derived primitive-set identity in its comparison fingerprint and inspectable report manifest.

### G3 runtime evidence

The keyless G3 reference executor reconstructs the accepted G2 candidate, mounts `SystemPrompt`, `ToolRuntime`, fixture primitives, metrics middleware, and the candidate as ordinary Cordis plugins, then disposes every owned fiber. Two alternating baseline/candidate pairs run through the pinned rc.6 public APIs; cancellation, nested primitive accounting, tool-registration cleanup, and exact artifact reconstruction are covered by tests.

The report manifest records the rc.6 package-family identity, the exact `pnpm-lock.yaml` digest `sha256:0d50b920570fac463c19222b46d11fdf7cb72b1a8078a334f8b2d98aa0f2e106`, and the explicitly role-labeled local source reference `47f943859bef60e4160492346772ded9b24f765a`. The source checkout is still not the executed package artifact and remained unmodified.

### L1 coding runtime evidence

The Spec 0004 coding executor uses the same public Cordis/DSH lifecycle and exact rc.6 dependency identity. It mounts `SystemPrompt`, `ToolRuntime`, the source-owned read/count primitives, one trusted in-memory exact-replace primitive, metrics middleware, and—only for the candidate arm—the existing compiled composite plugin. Read, count, replace, and composite-nested operations all enter public `ctx.tools.execute`; every owned fiber and tool registration is checked during disposal.

Four alternating runs complete without credentials, network access, a DSH source checkout, core patching, or undocumented scheduler APIs. Compatibility tests cover nested primitive accounting, edit denial without partial mutation, candidate-Catalog rejection of the edit primitive, fresh workspace identity, and registration cleanup. The [coding report](../fixtures/reports/l1-coding-reference-report.json) records the exact lock and source-reference identities; it does not extend support beyond rc.6 or turn the local rc.5 checkout into the executed runtime artifact.

### G5 multi-capsule runtime evidence

Spec 0005 executes the unchanged coding executor for 12 ordered runs across three content-bound workspaces. Every read/count/edit and nested candidate step continues through the same public rc.6 ToolRuntime surfaces, and each run owns a new Cordis context, plugin fibers, tool registrations, and disposable workspace. Tests reject unresolved capsule/fixture mappings and confirm that executor task views omit split/grader/expected/report state.

The [G5 report](../fixtures/reports/l1-coding-multicapsule-report.json) binds three capsule/workspace ids, both validation/holdout splits, and the same exact dependency lock and source-reference identities. This repetition strengthens the tested rc.6 path but does not extend the supported DSH version range.

### G4 source reproduction evidence

On 2026-08-18, a separate clean EvoDSH clone installed the frozen dependency graph and passed `pnpm release:check` using Node.js `24.15.0` and pnpm `11.19.0`. The demo reconstructed the candidate and executed the rc.6 ToolRuntime path without a DSH source checkout, provider credential, or network access after installation. The release check recomputed the exact lockfile digest above and matched it to source identity, upstream documentation, and report provenance.

Repository CI is configured for Node.js `22.19.0` and `24.19.0`. This document does not claim a hosted CI pass until such a run exists, and the supported DSH identity remains exact rc.6 rather than a version range.

## Dependency boundary

```text
DSH Source Checkout ≠ EvoDSH Source Dependency
```

The local DSH checkout is used for:

- public API/source inspection;
- compatibility tests and debugging;
- upstream-change analysis;
- confirming behavioral contracts not yet clear from generated docs.

EvoDSH must not vendor or routinely edit that source tree. Normal integration should consume pinned published public packages and documented composition mechanisms.

## Integration order

Use the first sufficient option:

1. public DSH service, registry, or event;
2. normal DSH/Cordis plugin;
3. profile, preset, composition, or `--patch` overlay;
4. narrow EvoDSH adapter around the public capability.

For L1, there is no fifth “patch core” step. If all public routes are proven insufficient, G1 stops and a separate spec must reconsider the project constraint.

## Tool registration contract

The pinned `@deepseek-ai/dsh-tools` API supports registering a `ToolDefinition` through:

```ts
ctx.tools.register(definition)
```

The registration returns a disposer and is attached to the calling plugin lifecycle. EvoDSH must still make ownership explicit and test that candidate unload removes every registration/effect.

The L1 materialization path is:

```text
CompositeToolSpec
  → EvoDSH validation/compiler
  → DSH ToolDefinition
  → ctx.tools.register()
```

Registration success alone does not prove the candidate is safe, useful, or correctly disposable.

## Nested primitive execution contract

Composite steps must execute through the public ToolRuntime execution path:

```ts
ctx.tools.execute(...)
```

They must not import process/filesystem/network implementations or call a primitive's body directly. Re-entering ToolRuntime preserves the pinned runtime's:

- `tools/pre-execute` policy and approval decisions;
- registered monotonic guards;
- `tools/execute` around-dispatch wrappers such as timeout, retry, and metrics;
- tool body execution;
- `tools/post-execute` processing;
- final result observation.

The composite creates a distinct nested call identity and propagates from the enclosing execution:

- `agent`;
- `rootCallId`;
- `exec.token` as `parent`;
- cancellation `signal`.

It also forwards nested result semantics:

- each `additionalContexts` entry through the outer execution's context deferral;
- `concludesTurn` only when carried by an authoritative successful nested result.

The pinned DSH Code Mode bridge provides a concrete upstream example of nested dispatch with these identities and result semantics. EvoDSH may use that behavior as a compatibility reference, but must not depend on its internal scheduler API.

### Sandbox precision

ToolRuntime provides the policy/dispatch pipeline. It does not by itself promise one universal sandbox for every tool.

When a composite dispatches an existing shell or filesystem primitive, that primitive continues to use its configured capability/provider and sandbox behavior. If a candidate bypasses the primitive and invokes a host API directly, it bypasses those controls. Such a candidate is forbidden regardless of whether it passes a functional test.

## Session observation contract

`@deepseek-ai/dsh-session-query` defines `ctx.sessionQuery` and supports reads such as `readSession`, `listEvents`, and filtering/tracing operations useful to EvoDSH.

It is a service contract, not a standalone concrete plugin. A DSH composition must mount a compatible provider. The pinned upstream identifies `@deepseek-ai/dsh-session-query-sqlite` as its first concrete implementation.

The observer path is:

```text
mounted ctx.sessionQuery
  → detached raw SessionEvent[]
  → EvoDSH versioned normalizer
  → Trajectory
```

EvoDSH must not assume that installing the contract package automatically provides persisted query behavior.

## Native and Code Mode normalization

The pinned DSH identity records model-direct native calls with `tool/call` and `tool/result`. Code Mode records nested operations using `tool/code-dispatch-start` and `tool/code-dispatch`, while the outer `run_code` remains the model-visible transport.

The adapter must:

- reconstruct both event families;
- preserve root/parent/call identities and source sequence positions;
- avoid counting the outer `run_code` and its nested primitives as duplicate primitive work;
- keep unknown/orphaned events as invalid diagnostics;
- version the normalizer so an upstream event change cannot silently reinterpret old evidence.

EvoDSH-owned provenance and evaluation records should live in the EvoDSH artifact store. Do not depend on inventing undocumented nested DSH session event types as the sole source of truth.

## Candidate loading

Development and evaluation may load EvoDSH through a normal plugin, composition/profile, or `--patch` overlay.

Candidate evaluation uses a fresh isolated runtime/composition per run or another mechanism proven equivalent. Hot reload is a development convenience, not proof of clean candidate isolation.

Every load path must test:

- no name collision or silent override;
- complete registration before use;
- cancellation and quiescence;
- disposer execution;
- no state leakage into the next baseline/candidate run.

## Primitive Catalog boundary

The pinned DSH `ToolDefinition` exposes schemas and execution metadata, but EvoDSH cannot derive a sufficient static permission/capability proof from a tool name and JSON schema alone.

The trusted EvoDSH Primitive Catalog therefore binds exact tool/schema/upstream identities to capability classes and argument policies. It complements DSH runtime enforcement; it does not replace approval, guards, or sandbox providers.

Schema or tool-set drift invalidates the catalog binding and fails candidate validation until a maintainer reviews and versions the entry.

## Adapter rules

All DSH-specific operations have one narrow integration owner:

- session reads and event normalization;
- tool/schema lookup and catalog binding;
- candidate registration and disposal;
- nested dispatch and result forwarding;
- composition/profile/patch materialization;
- upstream identity and compatibility evidence.

Core trajectory, candidate, evaluation, and lineage models must not import undocumented internal paths.

Use of an undocumented implementation detail requires:

- a comment identifying it as internal;
- an adapter-level test;
- a removal condition;
- an accepted spec if it affects behavior or compatibility.

## L1 core-patch prohibition

For the accepted L1 scope:

> **EvoDSH MUST NOT modify DeepSeek Harness core.**

The source inspection found public primitives for session reading, tool definition/registration, nested execution, event observation, external plugin loading, and lifecycle disposal. The remaining evaluation, budget, catalog, and lineage behavior belongs in EvoDSH's trusted control plane rather than DSH core.

If implementation disproves this conclusion:

1. stop the L1 implementation at the failing gate;
2. record the exact missing capability and reproduction;
3. check every public extension route again;
4. draft a separate spec and Agent Note;
5. prefer proposing the generic capability upstream;
6. define an isolated patch, compatibility test, and removal path before any edit.

Do not weaken `MUST NOT` to an undocumented exception inside implementation work.

## Future direct upstream patch policy

Outside L1, a direct patch remains exceptional and requires:

1. accepted spec;
2. exact upstream identity;
3. exact missing public capability;
4. proof that service/event/plugin/composition routes are insufficient;
5. smallest isolated patch;
6. upstream compatibility and rollback tests;
7. patch owner, removal condition, and evaluation impact;
8. preference to upstream a generic capability.

Unavoidable patches must live in one obvious versioned location and never be scattered through a vendored tree.

## Upgrade procedure

For each proposed DSH upgrade:

1. record old and new package/commit identities;
2. inspect changes to every public API and event used by the adapter;
3. update lock and catalog schema identities;
4. run keyless adapter compatibility tests;
5. validate native and Code Mode fixtures;
6. validate candidate register/execute/dispose behavior;
7. rerun the reference L1 evaluation suite;
8. compare results without mixing an unrelated algorithm change;
9. update this document and a durable Agent Note when consequences change.

An upstream upgrade invalidates prior compatibility evidence until these steps pass. It does not automatically invalidate historical evaluation reports, which remain tied to their recorded identity.
