# Note 0001 — Downstream extension and external control plane

Status: Accepted

Date: 2026-08-16

Related: [`docs/architecture.md`](../../docs/architecture.md), [`docs/upstream.md`](../../docs/upstream.md), [`Spec 0001`](../../docs/specs/0001-l1-composite-tool-evolution.md)

## Context

EvoDSH needs to observe DSH sessions, register composite tools, execute primitives through DSH policy, evaluate candidates, and manage promotion/rollback. Calling the project “a DSH plugin” is too narrow because evaluation and promotion controls should not live inside candidate-reachable runtime state. Maintaining a DSH fork would make baseline comparison, upgrades, and independent project identity weaker.

The local upstream reference is DeepSeek Harness `0.1.0-rc.5` at commit `47f943859bef60e4160492346772ded9b24f765a`. Registry verification later showed that the required `rc.5` packages were not published, while `0.1.0-rc.6` packages were available without a matching public source `gitHead`. Runtime compatibility therefore binds to exact published package versions and lockfile integrity; source commits remain separate design references.

## Decision

EvoDSH is an independent downstream extension and evolution control layer for DSH.

- Runtime-facing observer and candidate tools integrate through public DSH services, events, plugins, profiles, and patch composition.
- Evaluation, curation, safety policy, provenance, promotion, and rollback remain in an EvoDSH-owned trusted control plane outside candidate reach.
- The DSH source checkout is a reference and compatibility target, not a vendored implementation surface.
- L1 must not modify DSH core. A future missing capability requires a separate accepted spec and minimal upstream-oriented patch proposal.

## Alternatives considered

### Permanent DSH fork

Rejected for L1. It increases merge cost, weakens comparison with an unmodified baseline, and hides whether public extension points are sufficient.

### Put all EvoDSH behavior in one DSH plugin

Rejected. It collapses the candidate and evaluator trust domains and couples benchmark orchestration to a long-lived agent runtime.

### Claim framework independence immediately

Rejected. L1 intentionally uses DSH session and ToolRuntime contracts. A narrow adapter makes future experimentation possible without pretending the current design is portable.

## Consequences

- The repository will likely have runtime and control-plane packages or entry points.
- DSH-specific APIs stay behind an adapter.
- Candidate loading/disposal needs compatibility tests against the pinned identity.
- Evaluation artifacts must identify published package versions and integrity. A source commit is additional provenance only when it actually matches or was used for source inspection.
- A DSH core change is a stop condition for the current L1 spec, not a convenient implementation step.

## Revisit when

- A required L1 capability is proven unavailable through public extensions.
- DSH publishes a stable control-plane or evaluation service that can safely replace an EvoDSH-owned component.
- A non-DSH runtime is implemented and exposes a genuinely shared abstraction.
