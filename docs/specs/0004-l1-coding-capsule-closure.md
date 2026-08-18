# Spec 0004 — L1 Coding Capsule Closure

Status: Implemented

Implementation: Complete

Owners: EvoDSH maintainers

Last updated: 2026-08-18

## Summary

Spec 0004 closes the remaining code-level criterion in Spec 0001 with one maintainer-authored, credential-free coding Task Capsule. Baseline and candidate update a TypeScript metadata constant to equal the protected source file's line count in fresh in-memory workspaces. Both arms use the same deterministic actor, edit primitive, budgets, and grader; the candidate's only controlled difference is the existing G2 `read + count` composite, reducing model-visible decisions without changing primitive work or task success.

The resulting report is a reproducible coding-fixture result. It closes the L1 implementation/control-path contract, but it is not evidence that a real model improves, that the effect generalizes, or that in-memory editing is a production sandbox.

## Problem and user value

G1–G4 prove DSH integration, bounded candidate compilation, paired evaluation, lineage, reproducible artifacts, and public source operation. The only explicit Spec 0001 implementation gap is a versioned coding capsule with a deterministic coding grader. The current line-count report returns a value but does not mutate source code, so it cannot honestly close that criterion.

The narrowest useful closure is a source-maintenance task for which the discovered `fixture_read_text → fixture_count_lines` pattern is directly relevant. This avoids fabricating a broad benchmark and avoids introducing provider credentials, arbitrary generated patches, or host command execution merely to satisfy a checklist.

## Goals

- Define one immutable, maintainer-authored TypeScript coding workspace and task.
- Reuse the exact compiled G2 candidate and version-1 G3 evaluation/report contracts.
- Add one trusted in-memory exact-replacement primitive for the deterministic actor without admitting it to the L1 Primitive Catalog.
- Make baseline and candidate perform the same three primitive operations while the candidate uses one fewer model-visible tool call.
- Grade the final workspace through a protected deterministic invariant, not actor self-report.
- Retain alternating repetitions, fresh workspaces, budgets, cleanup, report validation, and curator semantics.
- Commit a machine report and deterministic human summary and verify them in the default demo/release path.
- Close Spec 0001's implementation checklist while keeping real-model and general-performance claims explicitly unvalidated.

## Non-goals

- A real LLM/provider run, stochastic benchmark, statistical power claim, or production coding benchmark.
- Host filesystem writes, subprocesses, TypeScript execution, Docker, network access, or credentials.
- A general patch language, arbitrary code generation, diff application, or command grader.
- Admitting edit/write capabilities to the candidate Primitive Catalog.
- Changing the G3 report schema, fairness fingerprint algorithm, curator thresholds, promotion, or rollback semantics.
- Changing the existing G3 line-count artifact or replacing it as historical pipeline evidence.
- L2, L3, or L4 evolution.

## Terminology and scope

- **Coding reference capsule**: the single versioned source-maintenance task defined here.
- **Source file**: `src/reference.ts`, whose protected current content determines the expected line count.
- **Metadata file**: `src/reference-metadata.ts`, containing an exported `SOURCE_LINE_COUNT` constant that starts stale.
- **Exact replacement**: one trusted edit operation that succeeds only when a non-empty search string occurs exactly once in one workspace-relative file.
- **Deterministic coding actor**: trusted fixture executor that selects the same operations and derives the replacement from tool output in both arms.
- **Coding grader**: protected invariant that independently recomputes the source line count from the post-run workspace and validates the complete metadata file.

The candidate remains the existing compiled `evodsh_read_and_count` L1 artifact. The new edit primitive belongs to the trusted evaluation runtime. It is model-visible to the deterministic actor but absent from the Primitive Catalog, so the candidate compiler cannot compose or acquire its write capability.

## Coding workspace and task

The immutable starting fixture contains exactly:

```text
src/reference.ts
  export function greet(name: string): string {
    return `Hello, ${name}!`
  }

src/reference-metadata.ts
  export const SOURCE_LINE_COUNT = 0
```

The source content has no trailing newline, making the accepted reference line-count rule unambiguous. The task prompt is:

> Update `SOURCE_LINE_COUNT` in `src/reference-metadata.ts` to equal the current line count of `src/reference.ts`. Preserve the metadata file's export shape.

The only successful final metadata content for this fixture is:

```text
export const SOURCE_LINE_COUNT = 3
```

The expected value is not passed to the actor, candidate, or edit primitive. The actor derives it from ToolRuntime results; the protected grader independently recomputes it from the final workspace.

## Primitive and actor behavior

The coding runtime mounts the existing source-owned `fixture_read_text` and `fixture_count_lines` definitions plus a trusted `fixture_replace_text` definition.

Conceptual edit input/output:

```ts
interface ReplaceInput {
  path: string
  search: string
  replacement: string
}

interface ReplaceOutput {
  path: string
  replacements: 1
}
```

The primitive validates through closed JSON schemas and the workspace's normalized relative-path boundary. It rejects an empty search, missing file, zero matches, or more than one match before writing. It replaces exactly one literal occurrence and returns no file contents.

The baseline actor:

1. calls `fixture_read_text` for `src/reference.ts`;
2. calls `fixture_count_lines` using the structured read output;
3. calls `fixture_replace_text` on the metadata constant using the counted value.

The candidate actor:

1. calls `evodsh_read_and_count` for `src/reference.ts` and extracts the count step's structured output;
2. calls the same `fixture_replace_text` with the same derived replacement.

Both arms therefore dispatch exactly three primitives and make the same workspace edit. Baseline makes three model-visible calls; candidate makes two, one of which is a composite invocation. The actor fails the task when any output is malformed or any ToolRuntime call is denied or fails.

## Data contracts

No persisted schema changes are introduced. Spec 0002 version-1 contracts remain authoritative for workspace fixtures, Task Capsules, suites, plans, runs, reports, and summaries.

The coding artifacts are:

- `fixtures/reports/l1-coding-reference-report.json` — validated `EvaluationReport` JSON;
- `fixtures/reports/l1-coding-reference-summary.txt` — exact deterministic report projection.

The report's identities bind the new workspace contents, task prompt, environment policy, primitive-set digest including the edit provider, deterministic actor identity, protected grader digest, suite, candidate, baseline, budgets, ordering, and curator policy.

## DeepSeek Harness integration

The coding executor mounts `SystemPrompt`, `ToolRuntime`, primitive definitions, metric middleware, and the candidate through the same public Cordis/DSH lifecycle used by G3. It uses no DSH core patch or undocumented path.

Every read, count, edit, and composite-nested operation enters `ctx.tools.execute`. Metric middleware counts the three primitive names and preserves failed-dispatch accounting. All plugin fibers are disposed after every arm, and registered names must be absent before ToolRuntime disposal.

Compatibility remains limited to the exact published DSH `0.1.0-rc.6` dependency identity and lock digest already recorded in `docs/upstream.md`.

## Mutation and safety analysis

- The candidate spec, catalog, compiler, capabilities, and artifact remain unchanged.
- `fixture_replace_text` is not added to the G2/L1 Primitive Catalog and cannot appear in a compiled candidate.
- The edit primitive can touch only the active in-memory workspace through a normalized relative path.
- Exact replacement is fail-closed and cannot add a new file, match multiple locations, or access host state.
- The candidate receives no grader, expected value, report, prior outcome, threshold, or raw workspace reference.
- The executor writes one maintainer-authored TypeScript fixture only; it does not execute the edited source.
- Network, environment credentials, host filesystem, subprocesses, and model providers remain absent.

Required negative evidence includes absolute/traversal path denial, zero/multiple-match denial without partial write, catalog rejection of `fixture_replace_text`, stale coding artifact rejection, and preservation of existing protected-control/fairness tests.

## Evaluation plan

The suite contains exactly one validation capsule and two repetitions with `alternating-v1` order. It reuses `g3-reference-curator-v1` without changing its policy:

- candidate task success rate must be `1`;
- task-success regression tolerance is `0`;
- mean model-visible-call improvement must be at least `1`;
- safety violations, cleanup failures, and candidate failed primitive dispatches must be `0`.

Budgets allow both declared paths and fail closed on additional work:

- timeout: `1000ms`;
- model-visible calls: `4`;
- composite invocations: `1`;
- primitive dispatches: `4`;
- failed primitive dispatches: `0`.

The coding grader passes only when:

1. it can read both declared files from the protected post-run workspace;
2. it independently computes the same accepted line count rule;
3. the metadata file exactly equals `export const SOURCE_LINE_COUNT = <computed>`;
4. the actor result reports only the edited relative path and derived line count matching the invariant.

Every run is retained. Missing, extra, reordered, corrupted, cleanup-failed, or fingerprint-mismatched evidence remains invalid/inconclusive under Spec 0002.

Allowed measured claim:

> On the named deterministic coding reference suite and exact report, both arms satisfied the protected source-metadata invariant; the candidate used one fewer model-visible tool call while dispatching the same number of primitives.

This statement must include or link the report and must not be generalized to real models or other tasks.

## Observability and provenance

The report records all Spec 0002 manifest identities and separate model-visible/composite/primitive/failed-dispatch counters. The demo prints the coding suite, candidate, report, integrity, decision, and fixture-only boundary without emitting source contents or absolute paths.

The fixture is maintainer-authored and contains no user session, proprietary source, personal data, or credential. Artifact generation remains explicit; ordinary demo verification is read-only.

## Failure, promotion, and rollback

Malformed tool output, denied/failed edit, invalid grader result, budget exhaustion, cancellation, or task failure is retained as a negative task outcome. Runtime, identity, grader-registry, persistence, or cleanup failure is invalid/inconclusive. No fallback writes or artifact regeneration occur.

Eligibility remains suite-scoped. Spec 0004 does not automatically promote the coding candidate. Existing manual promotion and exact parent rollback behavior remains covered by Spec 0002/G3 evidence.

## Compatibility and migration

No schema migration is required. The coding profile is an additional immutable suite/report using existing contracts. Removing it later requires removing its artifact references and reopening the Spec 0001 coding criterion; it must not silently fall back to the line-count report.

The supported Node.js/pnpm/DSH identities remain unchanged.

## Acceptance criteria

- [x] One maintainer-authored coding fixture and capsule are content-bound and reconstructable.
- [x] Baseline and candidate both pass the protected post-edit invariant in fresh workspaces across two alternating repetitions.
- [x] Candidate uses one fewer model-visible call and the same three primitive dispatches without task-success regression.
- [x] The exact-replacement primitive rejects absolute/traversal paths and zero/multiple matches without modifying the workspace.
- [x] `fixture_replace_text` remains absent from the L1 Primitive Catalog and a proposal attempting to compose it is rejected.
- [x] Every runtime registration is disposed and no workspace state crosses runs.
- [x] Machine report and human summary regenerate deterministically and stale copies fail the default demo/release check.
- [x] Existing G1–G4 compatibility, safety, fairness, lineage, documentation, and release checks still pass.
- [x] Spec 0001 and public docs close the code-level L1 implementation while retaining the real-model/generalization non-claim.

## Test plan

### Unit

- Validate exact-replacement schemas and single-match behavior.
- Reject invalid paths, empty search, zero match, and multiple matches without mutation.
- Verify grader pass/fail evidence and actor-result consistency.

### Integration

- Reconstruct the existing candidate and execute all four planned coding arm runs through rc.6 ToolRuntime.
- Assert fresh workspace identities, final invariant success, stable counters, eligibility, and cleanup.
- Generate and verify coding artifacts through the public scripts.

### Negative safety/fairness

- Reject candidate composition of the non-cataloged edit primitive.
- Reject stale/malformed coding report and stale summary.
- Preserve existing mismatched capsule, protected grader, incomplete run, budget, cancellation, and lineage denial tests.

### Upstream compatibility

- Keep the exact dependency lock identity in the coding capsule/report manifest.
- Run the existing keyless DSH compatibility tests and coding executor through public ToolRuntime without credentials.

## Documentation impact

- `README.md` and `README.zh-CN.md`: coding reference result and non-claim.
- `docs/README.md` and `docs/development.md`: Spec 0001 implementation closure and verification.
- `docs/evaluation.md`: coding reference profile and allowed claim.
- `docs/safety.md`: trusted in-memory edit boundary and non-catalog status.
- `docs/limitations.md`: deterministic actor and single-task generalization limit.
- `docs/upstream.md`: coding ToolRuntime compatibility evidence.
- `.agents/notes/0006-coding-closure-without-code-execution.md`: durable rationale.

## Alternatives considered

- Execute arbitrary generated TypeScript and run tests. Rejected because it requires a new hostile-code/process-isolation and command-grader contract.
- Use a real model now. Rejected because provider credentials, stochastic methodology, cost, and broader benchmark design are not needed to close the code control path.
- Reuse the value-returning G3 line-count task and mark Spec 0001 complete. Rejected because it does not modify code and would weaken the explicit coding criterion.
- Add the edit primitive to the candidate catalog. Rejected because the discovered candidate does not require it and doing so would expand the L1 mutation surface.

## Open questions

None.

## Revision history

- 2026-08-18 — Accepted the deterministic TypeScript metadata coding capsule, trusted non-cataloged edit primitive, protected invariant grader, and scoped claim boundary.
- 2026-08-18 — Implemented the capsule, rc.6 ToolRuntime executor, protected grader, denial/cleanup tests, deterministic artifacts, freshness checks, and public documentation; all acceptance criteria are complete.
