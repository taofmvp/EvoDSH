# Agent Notes

Agent Notes preserve durable design rationale, credible alternatives, and consequences that would otherwise be lost after a spec or implementation changes.

They do not authorize implementation. Specs own intended behavior; reference docs own the current contract.

## When to write a note

Write or update an Agent Note when a change makes a durable decision about:

- system boundaries or trust domains;
- evaluation validity or benchmark methodology;
- safety and mutation limits;
- DeepSeek Harness integration or upstream patches;
- data identity, provenance, promotion, or rollback;
- a rejected alternative likely to be proposed again.

Do not create a note for routine implementation detail or a temporary work log.

## Format

Use a four-digit sequence and descriptive filename. Include:

```text
# Note NNNN — Decision

Status: Accepted | Superseded
Date: YYYY-MM-DD
Related: links

## Context
## Decision
## Alternatives considered
## Consequences
## Revisit when
```

Notes are append-oriented. If the decision changes materially, add a new note and mark the old one superseded rather than erasing the original reasoning.

## Index

| Note | Status | Decision |
|---|---|---|
| [`0001`](0001-downstream-extension-and-control-plane.md) | Accepted | Use DSH runtime extensions plus an external trusted control plane; do not fork DSH for L1 |
| [`0002`](0002-static-composites-and-primitive-catalog.md) | Accepted | Keep L1 composite semantics static and validate them against a trusted Primitive Catalog |
| [`0003`](0003-g2-reference-catalog.md) | Accepted | Use a fixture-only Catalog for G2 rather than silently admitting production filesystem providers |
| [`0004`](0004-g3-reference-evaluation-boundary.md) | Accepted | Keep the G3 reference evaluator keyless, deterministic, and fixture-bounded without claiming production isolation or model performance |
| [`0005`](0005-g4-public-source-and-license.md) | Accepted | Release G4 as an MIT-licensed public source reference, not a registry package or benchmark claim |
| [`0006`](0006-coding-closure-without-code-execution.md) | Accepted | Close the L1 code path with a protected coding invariant and no arbitrary code execution |
| [`0007`](0007-multicapsule-before-real-model.md) | Accepted | Strengthen deterministic evidence across three capsules before adding provider and sandbox complexity |
