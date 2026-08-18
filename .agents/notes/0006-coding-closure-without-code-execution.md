# Note 0006 — Close L1 with a coding invariant, not arbitrary code execution

Status: Accepted

Date: 2026-08-18

Related: [`Spec 0001`](../../docs/specs/0001-l1-composite-tool-evolution.md), [`Spec 0004`](../../docs/specs/0004-l1-coding-capsule-closure.md), [`evaluation.md`](../../docs/evaluation.md), [`safety.md`](../../docs/safety.md)

## Context

After G4, EvoDSH's remaining code-level criterion is a reproducible coding Task Capsule with a deterministic coding grader. The existing fixture returns a line count but never changes source. A real-model arbitrary patch benchmark would add credentials, stochastic methodology, hostile-code execution, process isolation, and command-grader admission—several independent security and evaluation problems.

The existing L1 candidate composes `read + count`. A code-maintenance task that updates source metadata from the protected source line count makes that composite relevant without changing its mutation surface.

## Decision

Use one maintainer-authored in-memory TypeScript workspace whose stale exported line-count constant must be updated. A deterministic actor derives the edit from ToolRuntime results. A trusted exact-replacement primitive performs the workspace-only edit, and a protected grader independently recomputes the invariant from final files.

Keep the edit primitive outside the L1 Primitive Catalog. The candidate can only perform its already validated read/count composite; the evaluator-owned actor performs the same edit in both arms. Do not execute the edited TypeScript or claim a malicious-code sandbox.

Use the existing version-1 paired-evaluation, report, curator, lineage, and rollback contracts. The new result may close the code-level L1 implementation criterion, but public language must continue to deny real-model, broad coding-performance, and production-isolation claims.

## Alternatives considered

### Run a real provider and repository test suite

Deferred. It would be more externally persuasive, but it requires accepted model, credential, isolation, benchmark, cost, and statistical contracts. Those are not necessary for the current code closure.

### Execute a generated patch in-process

Rejected. TypeScript compilation or a VM is not a sufficient hostile-code boundary, and arbitrary execution is outside the accepted L1 candidate language.

### Grade an exact hard-coded patch supplied to the actor

Rejected. The actor must derive the replacement from tool output, and the protected grader must recompute the invariant independently.

### Admit the edit primitive to candidate evolution

Rejected. It would expand the mutation surface without discovery evidence or need; evaluator task capabilities and candidate-compilable capabilities are separate trust decisions.

## Consequences

- The full code path includes an actual source mutation and post-edit deterministic grader.
- The candidate benefit is task-relevant and inspectable: one fewer model-visible decision with the same primitive work.
- No credentials, host commands, arbitrary code execution, or production sandbox claim is introduced.
- The evidence remains a single deterministic synthetic coding fixture and cannot establish real-model or general coding improvement.
- A later real-model benchmark requires a new spec rather than silently extending this profile.

## Revisit when

Revisit before executing generated code, admitting write tools to candidate evolution, mounting host workspaces, running commands/tests, adding a real provider, or publishing a generalized performance claim.
