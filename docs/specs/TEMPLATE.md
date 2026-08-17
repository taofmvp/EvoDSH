# Spec NNNN — Title

Status: Draft

Implementation: Not started

Owners: Unassigned

Last updated: YYYY-MM-DD

## Summary

One paragraph describing the behavior, target user, and intended outcome.

## Problem and user value

What concrete problem exists? Why is solving it valuable now? Include evidence or state that the hypothesis is unvalidated.

## Goals

- Goal one.

## Non-goals

- Explicitly excluded adjacent work.

## Terminology and scope

Define ambiguous terms and the exact runtime, control-plane, trust, and mutation boundaries.

## Proposed behavior

Describe inputs, outputs, state transitions, lifecycle, cancellation, failure behavior, and user-visible semantics.

## Data contracts

Define serialized schemas, immutable identities, versioning, validation boundaries, and migration behavior. Conceptual types are acceptable only when they remove ambiguity.

## DeepSeek Harness integration

List public DSH packages, services, events, plugin/profile/patch mechanisms, nested execution behavior, and the exact supported upstream identity. Explain disposal and compatibility testing.

If a core patch is proposed, prove why every public extension route is insufficient and define removal/upstreaming criteria.

## Mutation and safety analysis

State:

- allowed mutation surface;
- protected controls;
- capability and argument restrictions;
- isolation and credential behavior;
- data privacy and supply-chain implications;
- fail-closed conditions;
- required negative tests.

## Evaluation plan

Define:

- Task Capsules and discovery/validation separation;
- baseline/candidate equivalence;
- deterministic and optional secondary graders;
- north-star, constraint, and diagnostic metrics;
- predeclared thresholds;
- repeated-run strategy where applicable;
- invalid or inconclusive comparison rules;
- required report artifacts and allowed claims.

## Observability and provenance

Define logs, metrics, artifact identities, redaction, lineage, and how a result can be reconstructed.

## Failure, promotion, and rollback

Describe validation failure, infrastructure failure, runtime failure, curator outcome, promotion authority, and deterministic rollback.

## Compatibility and migration

Describe supported versions, upgrade behavior, storage/schema migration, and removal of obsolete paths.

## Acceptance criteria

- [ ] One externally observable success criterion.
- [ ] One failure or invalid-input criterion.
- [ ] One safety denial criterion where applicable.
- [ ] One compatibility criterion where applicable.
- [ ] Documentation and reproducible evidence are updated.

## Test plan

### Unit

- Focused behavior.

### Integration

- Boundary behavior.

### Negative safety/fairness

- Protected or unfair behavior is rejected.

### Upstream compatibility

- Pinned DSH contract is exercised without model credentials where possible.

## Documentation impact

List owning documents that must change.

## Alternatives considered

Summarize credible alternatives. Put durable rationale in an Agent Note if it will outlive this feature.

## Open questions

List only questions that block acceptance. Use `None` when resolved.

## Revision history

- YYYY-MM-DD — Draft created.
