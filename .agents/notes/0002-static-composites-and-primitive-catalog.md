# Note 0002 — Static composites and a trusted Primitive Catalog

Status: Accepted

Date: 2026-08-16

Related: [`docs/architecture.md`](../../docs/architecture.md), [`docs/safety.md`](../../docs/safety.md), [`Spec 0001`](../../docs/specs/0001-l1-composite-tool-evolution.md)

## Context

Repeated coding trajectories often include adaptive behavior: inspect an error, reason about it, then produce a different edit. A general workflow language capable of reproducing that behavior would need expressions, branching, loops, model calls, or arbitrary code. That would substantially expand the mutation and security surface beyond an L1 MVP.

The inspected DSH tool definition exposes tool schemas and runtime policy hooks, but does not provide a static per-tool capability and argument-policy manifest sufficient for EvoDSH to prove permission monotonicity before execution.

## Decision

L1 uses a finite, sequential, fail-fast composite specification.

- Arguments can be assembled only from typed composite inputs, JSON literals, and direct prior-step output references.
- No loops, recursion, arbitrary expressions, dynamic tool selection, model calls, or proposer-authored source code are allowed.
- Every step targets a non-candidate primitive in a trusted, versioned Primitive Catalog.
- The catalog binds tool/schema identity to capabilities and a trusted argument validator.
- Unknown tools, schema drift, or unprovable capability/argument safety reject the candidate.

## Alternatives considered

### Generate arbitrary TypeScript plugins

Rejected for v0. Static inspection would be incomplete, runtime isolation requirements would dominate the project, and the proposer could bypass DSH ToolRuntime.

### Add a full declarative workflow language

Rejected for v0. Conditions, loops, transformations, and recovery policies create a much larger evaluator and safety burden before the core thesis is demonstrated.

### Trust tool names or DSH schemas as capability metadata

Rejected. Names and JSON schemas do not prove filesystem, process, network, credential, or approval behavior.

## Consequences

- Some frequent trajectories are diagnostic only and cannot become L1 candidates.
- The README demo must use a genuinely static sequence rather than an adaptive edit/test loop.
- Shell, filesystem write, and network primitives require explicit catalog entries and argument policies; they are not safe merely because they are registered DSH tools.
- Catalog changes are trusted policy changes requiring review, tests, and versioned identity.
- A future adaptive mutation language requires a new mutation level or dedicated spec and safety model.

## Revisit when

- L1 produces credible evidence but useful patterns consistently require one narrowly defined conditional.
- DSH adds a stable capability manifest that can replace or generate parts of the catalog.
- Isolation and program analysis are strong enough to justify a broader mutation representation.
