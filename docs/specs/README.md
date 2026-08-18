# Specification process

Specs define intended non-trivial EvoDSH behavior before implementation. They are change contracts, not implementation diaries and not proof that a feature already exists.

## When a spec is required

A spec is required for:

- a feature or externally visible behavior change;
- a new mutation class or expansion of the mutation surface;
- evaluation, grader, metric, threshold, or promotion changes;
- safety, approval, sandbox, credential, or isolation changes;
- a new or changed DSH integration assumption;
- persistent schema or provenance changes;
- a direct upstream patch;
- a decision that materially changes compatibility or rollback.

Typos, link repairs, and wording changes that do not alter a contract do not require a separate spec.

## Statuses

| Status | Meaning |
|---|---|
| Draft | Being explored; not authorized for implementation claims |
| Proposed | Complete enough for review |
| Accepted | Scope and contract approved; implementation may begin |
| Implemented | Acceptance criteria are satisfied and verification is recorded |
| Superseded | Replaced by a named later spec |
| Rejected | Deliberately not pursued; rationale retained |

Acceptance and implementation are separate fields. An accepted spec must not be presented as shipped functionality.

## Required front matter

Every spec starts with:

```text
# Spec NNNN — Title

Status: Draft
Implementation: Not started
Owners: ...
Last updated: YYYY-MM-DD
```

Use a four-digit monotonically increasing number and a descriptive kebab-case filename, for example `0002-task-capsule-schema.md`.

## Required content

Use [`TEMPLATE.md`](TEMPLATE.md). A spec must resolve:

- problem and user value;
- goals and explicit non-goals;
- terminology and system boundary;
- behavior and serialized data contracts;
- DSH integration points and supported identity;
- mutation and trust boundaries;
- failure, cancellation, lifecycle and rollback behavior;
- evaluation methodology and invalid-comparison rules;
- observability, privacy and provenance;
- acceptance criteria and tests;
- documentation and compatibility impact;
- open questions that genuinely block implementation.

“Implementation will decide” is acceptable only for a local detail that cannot change public behavior, trust, fairness, or compatibility.

## Lifecycle

1. Copy the template and assign the next number.
2. Keep the status `Draft` while material questions remain.
3. Move to `Proposed` when the contract is reviewable end to end.
4. A maintainer records acceptance and changes the status to `Accepted`.
5. Implementation and focused tests follow the accepted scope.
6. Update the spec if implementation reveals a contractual error; do not silently diverge.
7. Mark `Implemented` only after every acceptance criterion is satisfied or explicitly revised and accepted.
8. Supersede rather than rewrite history when a later design replaces the core decision.

Material changes to an accepted spec require review and a short revision entry. Changing code first and editing the spec afterward is not spec-first development.

## Current registry

| Spec | Status | Implementation | Scope |
|---|---|---|---|
| [`0001`](0001-l1-composite-tool-evolution.md) | Implemented | Complete | L1 bounded composite-tool evolution MVP |
| [`0002`](0002-g3-paired-evaluation-and-lineage.md) | Implemented | Complete | G3 paired evaluation, curator, lineage, promotion, and rollback |
| [`0003`](0003-g4-public-reference-mvp.md) | Implemented | Complete | G4 public source setup, read-only demo, release checks, governance, and claim boundary |
| [`0004`](0004-l1-coding-capsule-closure.md) | Implemented | Complete | Deterministic coding capsule, trusted non-cataloged edit, protected grader, and L1 code closure |
| [`0005`](0005-l1-multicapsule-coding-evaluation.md) | Implemented | Complete | Three-capsule deterministic coding evaluation with a qualified post-candidate holdout |

## Relationship to other documents

- Specs define intended behavior and acceptance.
- [`../architecture.md`](../architecture.md) describes the current system contract.
- [`../evaluation.md`](../evaluation.md) owns cross-feature evaluation semantics.
- [`../safety.md`](../safety.md) owns protected controls and mutation boundaries.
- [`../upstream.md`](../upstream.md) owns DSH compatibility and patch policy.
- [Agent Notes](../../.agents/notes/README.md) preserve rationale and alternatives.

If documents disagree, stop and reconcile the owning documents before implementation.
