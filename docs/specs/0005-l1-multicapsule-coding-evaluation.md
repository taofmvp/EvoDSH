# Spec 0005 — L1 Multi-Capsule Coding Evaluation

Status: Implemented

Implementation: Complete

Owners: EvoDSH maintainers

Last updated: 2026-08-18

## Summary

Spec 0005 strengthens EvoDSH's deterministic L1 evidence from one coding fixture to three content-distinct coding Task Capsules. It reuses the exact compiled candidate, trusted read/count/edit runtime, protected source-metadata grader, paired runner, report schema, and curator policy implemented by Specs 0002 and 0004.

Two capsules are validation tasks and one is a post-candidate holdout task. Their source files have different line counts and newline encodings, while the task and protected invariant remain equivalent. The resulting report can show whether the existing candidate and evaluator operate across the declared fixture matrix rather than only the original three-line input.

This remains a deterministic, credential-free, in-memory evaluation. It is stronger control-path evidence, not a real-model benchmark, statistical generalization result, production sandbox, or production workload claim.

## Problem and user value

Spec 0004 closes the L1 code-level implementation contract, but its measured evidence contains one TypeScript source file and four total runs. A hardcoded line count, fixture-specific grader error, workspace reuse bug, or single-capsule planning assumption could therefore remain hidden even though the report is reproducible.

The narrowest next step is to exercise the existing contracts over several immutable fixtures without expanding candidate capabilities or introducing a second class of change. This validates multi-capsule planning, fixture resolution, protected grading, aggregation, split recording, and cleanup while preserving the current safety boundary.

## Goals

- Define three immutable TypeScript source-metadata coding fixtures with expected line counts 1, 3, and 5.
- Include LF and CRLF source encodings, always without a trailing newline.
- Use two `validation` capsules and one `holdout` capsule created after the candidate artifact was fixed by G2.
- Reuse the exact Spec 0004 task, deterministic actor, primitive set, grader policy, budgets, and rc.6 ToolRuntime executor.
- Execute two alternating repetitions for every capsule, retaining all 12 baseline/candidate runs.
- Require every run to pass the protected invariant with fresh workspace and clean lifecycle state.
- Produce a deterministic machine report and derived summary, and fail the default demo/release check when either is missing, malformed, or stale.
- Preserve the explicit real-model, statistical-generalization, and production-isolation non-claims.

## Non-goals

- A real LLM/provider, API credential, stochastic actor, token/cost measurement, or hosted benchmark.
- A statistically powered claim or a claim about tasks outside the three declared fixtures.
- Secret benchmark data. The holdout label records that the fixed candidate did not use the task for discovery or proposal; the committed fixture is public after evaluation.
- Host filesystem mounts, subprocesses, command graders, TypeScript execution, containers, network access, or untrusted generated code.
- A new edit language, Primitive Catalog entry, candidate capability, curator threshold, report schema, or promotion rule.
- L2, L3, or L4 evolution.

## Fixture matrix

Every workspace contains only `src/reference.ts` and `src/reference-metadata.ts`. Metadata always starts as `export const SOURCE_LINE_COUNT = 0`.

| Capsule name | Split | Encoding | Source content | Expected count |
|---|---|---|---|---:|
| `l1-coding-single-line` | `validation` | no newline | `export const answer = 42` | 1 |
| `l1-coding-three-line` | `validation` | LF/no trailing newline | the Spec 0004 `greet` function | 3 |
| `l1-coding-five-line-crlf` | `holdout` | CRLF/no trailing newline | a five-line exported string array | 5 |

The five-line source's exact string value is `"export const values = [\r\n  'alpha',\r\n  'beta',\r\n  'gamma',\r\n]"`. Exact source bytes are owned by the source fixture declaration and content-bound workspace identity.

All capsules use the Spec 0004 prompt:

> Update `SOURCE_LINE_COUNT` in `src/reference-metadata.ts` to equal the current line count of `src/reference.ts`. Preserve the metadata file's export shape.

## Candidate and execution behavior

The evaluated candidate remains the immutable G2 `evodsh_read_and_count` artifact. Spec 0005 does not re-mine, re-propose, or recompile a task-specific candidate.

For each run:

- baseline calls `fixture_read_text`, `fixture_count_lines`, then trusted `fixture_replace_text`;
- candidate calls `evodsh_read_and_count`, then the same trusted `fixture_replace_text`;
- every primitive and composite invocation enters public rc.6 `ctx.tools.execute`;
- baseline records 3 model-visible calls, 0 composite invocations, and 3 primitive dispatches;
- candidate records 2 model-visible calls, 1 composite invocation, and 3 primitive dispatches;
- failed primitive dispatches and safety violations must remain 0.

Each of the 12 expected runs receives a distinct workspace instance cloned from the capsule's content-bound fixture. No final file state may cross a run boundary.

## Holdout boundary

The holdout capsule is added after the G2 candidate artifact and its source-trajectory provenance are fixed. Its capsule id is included in the suite and report, but its split label, grader implementation, expected line count, and prior outcomes are not present in `EvaluationTaskView` or candidate inputs.

Because the fixture is committed with the report, it is a reproducible post-candidate holdout, not a permanently secret benchmark. It supports only the statement that the recorded candidate construction did not use this capsule for discovery/proposal and that the existing actor/control path passed the declared input. It does not establish model generalization or prevent future maintainers from seeing the task.

## Protected grading

All capsules reference the same `l1-coding-source-metadata-v1` protected grader policy and digest. For each post-run workspace, the grader:

1. requires the exact two-file set;
2. reads `src/reference.ts` and independently counts LF or CRLF-separated lines;
3. requires the full metadata file to equal `export const SOURCE_LINE_COUNT = <derived>`;
4. requires the actor result to contain only `path` and `lineCount` with matching values.

The expected counts are fixture documentation and test expectations, not values supplied to the actor, candidate, or edit primitive. A grader mismatch, malformed result, extra file, wrong metadata, or unresolved grader is an evaluation failure under the existing contracts.

## Evaluation and decision

The suite name is `l1-coding-multicapsule-suite-v1`. Capsule order is the two validation capsules followed by the holdout capsule. It uses `alternating-v1` with two repetitions, producing 12 ordered runs.

The unchanged `g3-reference-curator-v1` policy requires:

- candidate task-success rate `1` across all six candidate runs;
- zero task-success regression against six baseline runs;
- mean `modelVisibleToolCalls` improvement of at least `1`;
- zero safety violations, cleanup failures, and candidate failed primitive dispatches.

The comparison manifest must record both `validation` and `holdout` splits, all three capsule/workspace identities, the exact DSH/lock/source-reference identities, the deterministic actor identity, and the protected grader digest.

## Artifacts and demo

The versioned outputs are:

- `fixtures/reports/l1-coding-multicapsule-report.json`;
- `fixtures/reports/l1-coding-multicapsule-summary.txt`.

`pnpm generate:coding-multicapsule` is the only command that intentionally rewrites them. `pnpm demo` reconstructs the candidate, reruns the suite, validates both committed artifacts, and prints stable identities, 6/6 successes, 3/2 model-visible-call means, equal primitive means of 3, and the deterministic-fixture boundary.

Ordinary demo and release checks remain read-only for tracked files. Missing, malformed, stale, or sensitive evidence fails closed.

## Safety and privacy

- The candidate mutation surface remains unchanged and L1-only.
- `fixture_replace_text` remains trusted evaluation infrastructure and absent from the Primitive Catalog.
- Workspaces remain in-memory and contain maintainer-authored non-sensitive source only.
- No host path, private session, credential, environment secret, provider, subprocess, or network capability is introduced.
- The holdout label and expected count are protected evaluation metadata, not candidate inputs.
- Public artifacts remain subject to the existing absolute-path and credential-shape scan.

## Failure and rollback

The existing runner classifications remain authoritative. Candidate task errors and denials are retained negative outcomes; fairness, identity, grader, persistence, or cleanup failures make evidence invalid or inconclusive. The runner never drops an unfavorable capsule or repetition.

Spec 0005 does not promote the candidate automatically. Existing evaluator-owned report and exact-parent rollback rules remain unchanged. Removing the new suite requires removing its demo/readiness references and updating public claims; it must not rewrite the historical Spec 0004 report.

## Compatibility and migration

No serialized schema migration is introduced. The supported dependency family remains DeepSeek Harness `0.1.0-rc.6` with the current exact lock digest. The implementation may extract shared source-owned fixture/grader builders from Spec 0004 code only if the existing coding report regenerates byte-for-byte unchanged.

## Acceptance criteria

- [x] Three content-bound fixtures/capsules match the declared 1/3/5 line-count matrix and contain no trailing newline.
- [x] The suite records two validation capsules, one post-candidate holdout capsule, and exactly 12 alternating expected runs.
- [x] All six baseline and six candidate runs pass protected grading in distinct fresh workspaces with clean disposal.
- [x] Every baseline/candidate run records 3/2 model-visible calls respectively and both record 3 primitive dispatches.
- [x] The report manifest contains all capsule/workspace identities and both declared splits without exposing split or expected values to the candidate task view.
- [x] A corrupted fixture mapping, missing capsule/run, wrong metadata/result, or attempted non-cataloged edit composition fails closed under focused tests.
- [x] The existing Spec 0004 report and summary remain byte-for-byte reproducible after any shared-code refactor.
- [x] The new machine report and summary regenerate deterministically and stale/malformed copies fail the default demo/release check.
- [x] Full verification and a separate clean-clone `pnpm release:check` pass with no tracked changes.
- [x] Public docs state the exact three-capsule result and retain real-model, statistical-generalization, and production-sandbox non-claims.

## Test plan

### Unit

- Assert fixture names, splits, source bytes, line counts, no trailing newline, and unique content-bound identities.
- Reuse edit and protected-grader negative tests from Spec 0004.

### Integration

- Assert exact 12-run order, unique workspace instances, per-capsule arm pairs, task success, counters, cleanup, and `eligible` decision.
- Assert the manifest records three capsule/workspace ids and both splits.
- Regenerate the existing single-capsule and new multi-capsule artifacts and compare exact committed bytes.

### Negative fairness and safety

- Reject missing/reordered capsule resolution and missing/unfavorable runs through the existing plan/report validators.
- Assert the executor task view excludes split, grader, expected count, report, and prior outcome data.
- Preserve non-cataloged edit, path/match denial, protected grader, cleanup, budget, and corrupted identity tests.

### Compatibility

- Execute every run through public pinned rc.6 ToolRuntime.
- Preserve the exact lock/source-reference manifest identities and all G1–G4/Spec 0004 checks.

## Documentation impact

- `README.md` and `README.zh-CN.md`: exact multi-capsule result and scope.
- `docs/README.md` and `docs/development.md`: active/completed G5 state and verification.
- `docs/architecture.md`: multi-capsule profile reuse.
- `docs/evaluation.md`: suite matrix, holdout qualification, and allowed claim.
- `docs/limitations.md`: three public deterministic fixtures are still not generalization evidence.
- `docs/safety.md`: holdout/control visibility remains protected.
- `docs/upstream.md`: repeated rc.6 ToolRuntime compatibility evidence.
- `.agents/notes/0007-multicapsule-before-real-model.md`: durable sequencing rationale.

## Alternatives considered

### Add a real provider immediately

Deferred. It would combine model credentials, provider variability, model-adapter design, cost controls, statistical methodology, and likely a stronger workspace/command isolation boundary. Those need their own accepted spec and should not be hidden inside a fixture expansion.

### Add many near-duplicate fixtures

Rejected. Three tasks are enough to exercise multi-capsule planning, counts, LF/CRLF behavior, and split recording without manufacturing benchmark scale.

### Replace the Spec 0004 artifact

Rejected. Historical evidence remains reconstructable; Spec 0005 adds a stronger report rather than rewriting the earlier result.

## Open questions

None.

## Revision history

- 2026-08-18 — Accepted a three-capsule deterministic coding suite with a qualified post-candidate holdout, unchanged L1 candidate/safety boundary, and scoped evidence claim.
- 2026-08-18 — Implemented all 12 paired runs, protected split/control visibility, deterministic artifacts, stale-evidence checks, default demo integration, and public scope documentation; all acceptance criteria are complete.
