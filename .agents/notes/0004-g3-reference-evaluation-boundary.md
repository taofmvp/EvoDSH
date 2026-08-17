# Note 0004 — Keep the G3 reference evaluator keyless and fixture-bounded

Status: Accepted

Date: 2026-08-17

Related: [`Spec 0002`](../../docs/specs/0002-g3-paired-evaluation-and-lineage.md), [`evaluation.md`](../../docs/evaluation.md), [`safety.md`](../../docs/safety.md)

## Context

G3 must prove fair pairing, deterministic grading, report integrity, curation, and rollback. A real-model coding benchmark would also introduce provider variability, credentials, production filesystem/process isolation, grader command admission, cost, and statistical methodology. Those concerns could obscure whether the control-plane invariants themselves work.

## Decision

Use a keyless deterministic fixture actor, protected pre-registered grader, and fresh in-memory workspace instance for the G3 reference profile. Hold the model/runtime identity equal between arms, vary only the declared composition, execute the G2 candidate through public DSH ToolRuntime, and label the resulting evidence as pipeline evidence rather than model-performance evidence.

The reference curator uses thresholds fixed in Spec 0002. Eligibility remains scoped to that named fixture suite and does not authorize a public improvement claim.

## Alternatives considered

### Start with a real model and host coding workspace

Rejected for G3. It couples control-plane validation to credentials, stochastic behavior, production sandbox assumptions, and benchmark design before those have their own accepted contracts.

### Treat in-memory isolation as a production sandbox

Rejected. It establishes fresh logical state and control-plane separation only; arbitrary hostile code remains outside the v0 candidate language and outside this isolation claim.

### Skip an eligible reference case and test rejection only

Rejected. Negative paths are essential, but the promotion/rollback state machine also needs one safe, deterministic, suite-scoped eligible artifact.

## Consequences

- G3 remains deterministic, inexpensive, credential-free, and reproducible.
- Counter semantics and curator branches can be tested without provider noise.
- The reference result cannot support claims about real agent quality, speed, cost, or generality.
- Production coding evaluation still requires accepted workspace/process isolation, model adapter, command-grader, and benchmark methodology.

## Revisit when

Revisit before adding a real model/provider, command execution, host filesystem workspace, network access, or publishing a performance benchmark.
