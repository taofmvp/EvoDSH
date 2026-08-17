# Note 0005 — Release G4 as an MIT-licensed public source reference

Status: Accepted

Date: 2026-08-18

Related: [`Spec 0003`](../../docs/specs/0003-g4-public-reference-mvp.md), [`upstream.md`](../../docs/upstream.md), [`development.md`](../../docs/development.md)

## Context

G4 needs a clear release unit and license. EvoDSH currently has a private TypeScript package with no accepted stable consumer API, package-registry ownership, hosted service, or real-model benchmark. Its pinned DeepSeek Harness reference source is MIT-licensed, and the intended value of G4 is inspectable reproduction and downstream experimentation.

Treating a source-ready reference slice as an npm product would create unsupported API and distribution expectations. Leaving the repository unlicensed would prevent the reuse and contribution story that G4 is intended to enable.

## Decision

Release G4 as a source-distributed public reference MVP while keeping `package.json` private. Use the SPDX `MIT` license identifier and the standard MIT license text with `EvoDSH contributors` as the copyright holder.

Version `0.1.0` identifies this public source milestone; it is not an npm publication or stable-API promise. The supported entry point is the documented clean-clone installation and credential-free demo. Public wording must call the current result deterministic fixture evidence and keep the unvalidated real-model thesis visible.

MIT aligns with the pinned upstream reference license and minimizes friction for inspection, reuse, and contribution. This project-level choice does not remove the obligation to comply with licenses of DeepSeek Harness packages and other dependencies.

## Alternatives considered

### Publish `@evodsh/core` to npm in G4

Rejected. No stable external API, registry coordinates, semantic-versioning policy, or consumer compatibility suite has been accepted.

### Keep the repository private or unlicensed

Rejected for G4. It conflicts with the public reproducibility and contribution goal and leaves reuse rights ambiguous.

### Use a copyleft or custom research license

Not selected. Copyleft could be a valid values choice, but it would add a different downstream adoption constraint without solving a current safety or evidence problem. A custom license would increase legal and adoption ambiguity.

### Call the fixture report a validated public benchmark

Rejected. Distribution readiness does not increase the strength of evaluation evidence.

## Consequences

- External users receive clear source reuse terms and a narrow supported reproduction path.
- The package stays protected from accidental registry publication.
- A future npm release or stable API requires a separate accepted contract and registry/consumer evidence.
- Public materials must retain upstream/dependency license notices where required and must not imply upstream endorsement.
- The public MVP can be complete while the broader real-model coding-performance hypothesis remains unvalidated.

## Revisit when

Revisit before registry publication, a stable public API, dual licensing, contributor-license agreements, hosted service terms, or a material change in upstream licensing.
