# Agent Note 0007 — Multi-capsule evidence before real-model execution

Status: Accepted

Date: 2026-08-18

## Context

Spec 0004 closes the L1 code/control-path implementation with one deterministic TypeScript fixture. The next evidence gap is task diversity, but a real provider would also require credentials, stochastic methodology, cost controls, model adapters, stronger workspace/process isolation, and command-grader admission.

## Decision

Exercise the existing immutable candidate and protected coding invariant over three content-distinct Task Capsules before introducing a real model. Include a CRLF post-candidate holdout capsule to test split recording and candidate/control visibility, while explicitly treating the committed holdout as public deterministic evidence rather than a secret or statistically general benchmark.

Keep the Primitive Catalog, candidate artifact, trusted edit boundary, report schema, curator, promotion policy, and DSH dependency identity unchanged. Add a new report instead of rewriting the single-capsule Spec 0004 evidence.

## Alternatives

### Real provider plus repository test suite

Deferred. It bundles several independent safety, cost, and evaluation contracts and would obscure whether multi-capsule orchestration itself is correct.

### Stop after one fixture

Rejected. One fixture cannot expose hardcoded-count behavior, newline-encoding errors, or multi-capsule plan/fixture-resolution defects.

### Call the public third fixture a generalization benchmark

Rejected. It is post-candidate holdout evidence for a fixed artifact, but it is committed and maintainer-authored. The claim must remain limited to the exact three fixtures and deterministic actor.

## Consequences

- G5 can strengthen evidence without credentials, host commands, or mutation-surface expansion.
- The suite will exercise 12 paired runs, three workspace identities, two splits, and one unchanged grader policy.
- Existing single-capsule evidence remains reproducible.
- Real-model execution still requires a later accepted spec.

## Revisit when

Revisit before adding a model provider, secret benchmark, host repository, subprocess/command grader, network access, or any generalized coding-performance claim.
