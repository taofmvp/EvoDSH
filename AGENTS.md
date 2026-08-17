# AGENTS.md

EvoDSH is a spec-first, downstream extension project built on DeepSeek Harness. Read [docs/README.md](docs/README.md) before making non-trivial changes.

## Standing orders

1. **Spec before implementation.** Every non-trivial feature, behavior change, evaluation change, safety change, DSH integration change, or new mutation type MUST have an accepted spec under [`docs/specs/`](docs/specs/README.md) before implementation is considered complete.
2. **Docs are part of the change.** A code change that changes behavior, configuration, evaluation semantics, safety policy, or integration assumptions MUST update its owning document in the same change.
3. **Plugins before core patches.** New EvoDSH behavior MUST prefer documented DeepSeek Harness plugin, service, event, profile, preset, or patch extension points. Do not modify DSH core merely because it is convenient.
4. **No unrestricted self-modification.** Mutation candidates MUST operate only inside the mutation surface allowed by the active spec and [safety policy](docs/safety.md).
5. **No evaluation, no evolution.** A candidate MUST NOT be promoted based on anecdotal success, transcript replay, model self-judgment alone, or "it did not crash."
6. **Evaluator and safety logic are protected.** Candidate code MUST NOT modify or weaken evaluators, graders, safety policy, approval policy, sandbox policy, curator rules, provenance records, or rollback logic.
7. **Preserve reproducibility.** Benchmark claims MUST be reconstructable from versioned Task Capsules, pinned dependencies/upstream identity, grader definitions, and evaluation reports.
8. **Do not fabricate results.** Example numbers must be labeled as examples. Never convert design targets into measured results.
9. **Keep v0 narrow.** Until the L1 MVP spec is complete, do not implement L2/L3/L4 mutation systems except for interfaces explicitly required by L1.
10. **Prefer the smallest vertical slice.** Avoid framework-building that is not required by the current accepted spec.

## Project identity

EvoDSH is an independent downstream repository that integrates with DeepSeek Harness.

The default boundary is:

```text
DeepSeek Harness upstream
        ↓
public extension points
        ↓
EvoDSH adapter/integration layer
        ↓
observer / proposer / evaluator / curator / applier
```

Do not turn EvoDSH into a long-lived source fork by default. See [docs/upstream.md](docs/upstream.md).

## Authoritative document index

Read the smallest set that owns the work:

| Subject | Authority |
|---|---|
| Project positioning and public story | [`README.md`](README.md) |
| Documentation map | [`docs/README.md`](docs/README.md) |
| System components and data flow | [`docs/architecture.md`](docs/architecture.md) |
| Contributor and AI coding workflow | [`docs/development.md`](docs/development.md) |
| Evaluation semantics and Task Capsules | [`docs/evaluation.md`](docs/evaluation.md) |
| Mutation surface and protected controls | [`docs/safety.md`](docs/safety.md) |
| DSH dependency and upstream patch policy | [`docs/upstream.md`](docs/upstream.md) |
| Spec lifecycle and format | [`docs/specs/README.md`](docs/specs/README.md) |
| Current MVP requirements | [`docs/specs/0001-l1-composite-tool-evolution.md`](docs/specs/0001-l1-composite-tool-evolution.md) |
| Durable design rationale | [`.agents/notes/README.md`](.agents/notes/README.md) |

Do not duplicate detailed facts across these files. Put each fact in its owning document and link to it elsewhere.

## Spec-first workflow

For a non-trivial request:

1. Find the owning accepted spec.
2. If none exists, create or update a spec before substantial source changes.
3. Resolve scope, goals, non-goals, integration points, safety implications, evaluation method, acceptance criteria, and test plan in the spec.
4. Implement only the accepted scope.
5. Add focused tests and evaluation fixtures required by the spec.
6. Update affected docs.
7. Add or update an Agent Note when the change makes a durable architectural, evaluation, safety, or upstream-integration decision.
8. Run the narrowest relevant verification commands and report exactly what was run.

A spec is not permission to invent adjacent features.

## DSH integration rules

- Treat DeepSeek Harness public documentation and the pinned source version as the source of truth for DSH APIs.
- Prefer plugins and documented event/service extension points.
- Treat DSH `agent-loop` internals as upstream-owned.
- For the accepted L1 MVP, DSH core modification is prohibited. If a required capability is missing, stop the implementation gate and propose a separate spec rather than adding a local exception.
- Composite primitives MUST re-enter DSH ToolRuntime through `ctx.tools.execute()`; candidate code MUST NOT call primitive implementations or host filesystem/process/network APIs directly.
- Nested execution MUST propagate the calling agent, root call identity, parent execution token, and cancellation signal, and MUST forward nested `additionalContexts` and successful `concludesTurn` semantics.
- Session normalization MUST handle native tool events and Code Mode dispatch events without double counting the outer transport.
- `@deepseek-ai/dsh-session-query` is a service contract; do not assume the package alone mounts a concrete query provider.
- Outside the accepted L1 scope, any future direct upstream-core modification requires:
  - an accepted spec;
  - an explicit explanation of why extension points are insufficient;
  - a minimal isolated patch;
  - an upstream compatibility test;
  - documentation in [`docs/upstream.md`](docs/upstream.md);
  - a rollback/removal path.
- Never silently depend on undocumented internal paths when a public service or event exists.
- Pin the upstream version/commit used by evaluation artifacts.

## Evolution rules

For v0, the allowed mutation class is **L1 Composite Tool Evolution** only.

A v0 candidate may:

- compose allowlisted existing primitive operations;
- add a new EvoDSH-owned composite tool;
- add candidate-local metadata needed for evaluation.
- use only finite sequential argument mappings from typed inputs, JSON literals, and earlier structured step outputs.

A v0 candidate may not:

- modify DSH core;
- contain arbitrary code, expressions, loops, recursion, dynamic tool names, open-ended branching, or candidate-to-candidate calls;
- add or change trusted Primitive Catalog entries or argument policies;
- modify model provider credentials;
- escalate filesystem, shell, network, sandbox, or approval permissions;
- change evaluator or grader implementation;
- change safety policy;
- change its own acceptance threshold;
- modify baseline benchmark definitions during the same evaluation;
- mutate L2 context representation, L3 agent-loop policy, or L4 global composition.

See [docs/safety.md](docs/safety.md).

## Evaluation rules

Historical DSH session replay is useful for regression and reconstruction, but it is **not** evidence that a changed harness performs better.

Performance comparisons use Task Capsules as defined in [docs/evaluation.md](docs/evaluation.md). Baseline and candidate must receive equivalent task definitions and isolated starting environments.

Use deterministic graders where possible. LLM-as-judge may be diagnostic or secondary unless the active spec explicitly defines and validates it.

## Coding rules

- TypeScript first unless a spec requires another language.
- Keep public interfaces small and typed.
- Validate untrusted or serialized data at the boundary where it enters EvoDSH.
- Prefer explicit data models over magic prompt conventions.
- Treat the Primitive Catalog, its capability vocabulary, and argument policies as protected trusted controls.
- Every side effect registered into DSH runtime must have a lifecycle owner and a disposer.
- Avoid hidden global state in candidate evaluation.
- Do not hide failures with broad catches or fallback-to-success behavior.
- Configuration that changes benchmark or mutation behavior must be explicit and serializable.
- Mutation provenance must be persisted as data, not reconstructed from logs heuristically.

## Testing rules

Every non-trivial behavior needs focused tests.

Changes touching evaluation must include tests proving at least one invalid or unfair comparison is rejected.

Changes touching safety must include a negative test showing the protected operation is denied.

Changes touching DSH integration must include a compatibility test against the pinned supported upstream version.

Tests and reports touching L1 efficiency must distinguish model-visible tool calls, composite invocations, primitive dispatches, and retries/failures.

Observer tests must cover both native and Code Mode event fixtures, including malformed/orphaned events and non-sequential concurrent evidence.

Do not replace behavioral tests with snapshot-only assertions.

## Documentation rules

Durable docs describe current contracts and accepted behavior, not chat reasoning or implementation diaries.

Use:

- specs for intended behavior and acceptance criteria;
- architecture/reference docs for current system behavior;
- Agent Notes for durable rationale and alternatives.

Do not write benchmark results into README until the evaluation artifact exists and can be reproduced.

## Definition of done

A non-trivial change is not done until:

- its accepted spec matches the implementation;
- focused tests pass;
- required evaluation artifacts are generated or updated;
- safety implications are covered;
- relevant docs are updated;
- upstream compatibility assumptions are explicit;
- no protected mutation surface was expanded accidentally.
