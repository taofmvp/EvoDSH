# Note 0003 — Fixture-only G2 reference catalog

Status: Accepted

Date: 2026-08-17

Related: [`docs/safety.md`](../../docs/safety.md), [`Spec 0001`](../../docs/specs/0001-l1-composite-tool-evolution.md)

## Context

G2 must prove pattern-to-candidate behavior, capability rejection, argument-policy enforcement, and DSH lifecycle integration. Automatically admitting a published filesystem or shell package would add provider, sandbox, approval, and host-data assumptions that G2 does not need and has not reviewed.

## Decision

Use two fixture-only primitives in the G2 reference composition:

- `fixture_read_text`, conservatively classified as `filesystem.read`, reads a closed maintainer-authored in-memory map and accepts only normalized workspace-relative paths;
- `fixture_count_lines`, classified as `pure.compute`, performs a deterministic side-effect-free transformation.

The entries bind exact reference-composition schemas and do not authorize another implementation with the same or a similar name. Production DSH tools require separate catalog entries tied to their actual package, schema, provider, capability, and argument policy identities.

## Alternatives considered

### Admit `@deepseek-ai/dsh-tool-fs` during G2

Rejected for this gate. Correct admission also requires choosing and verifying the filesystem provider, sandbox mode, approval behavior, workspace confinement, and package-specific schemas. Those are useful later, but they would obscure the observer-to-candidate control-plane proof.

### Use only capability-free pure functions

Rejected. It would not exercise the argument-policy denial and conservative capability-union paths required by G2.

### Trust a tool because its name is `read`

Rejected. Names do not establish implementation identity or safety properties.

## Consequences

- G2 can be deterministic, keyless, private-data-free, and reproducible.
- G2 proves the bounded control path, not production filesystem safety or task benefit.
- A later production catalog must not copy these entries while changing their bound implementation or schemas.
