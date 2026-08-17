# Contributing to EvoDSH

EvoDSH welcomes focused issues, documentation improvements, reproducibility reports, and bounded code changes. The project is spec-first because mutation, evaluation, safety, and upstream assumptions are part of the product contract.

## Before changing code

Read [AGENTS.md](AGENTS.md), [the documentation map](docs/README.md), and the smallest authoritative documents for the change. Any non-trivial behavior, evaluation, safety, DSH integration, persistent schema, or mutation change needs an accepted spec under `docs/specs/` before implementation is complete.

Discuss a proposal before investing in a broad framework, new mutation level, DSH core patch, real-provider integration, or benchmark claim. G4 supports L1 only.

## Development setup

Follow [Getting started](docs/getting-started.md). Before submitting a change, run:

```bash
pnpm release:check
```

Report the exact command and result. Changes to reference evaluation behavior must intentionally regenerate and review the committed report and summary.

## Change expectations

- Prefer the smallest vertical slice covered by an accepted spec.
- Use documented DSH extension points and keep the upstream source checkout unmodified.
- Add focused behavioral tests, including safety denial or unfair-comparison rejection when relevant.
- Update owning documentation in the same change; keep English and Chinese README claims materially aligned.
- Preserve immutable identities, provenance, lifecycle disposal, and explicit failure behavior.
- Never include credentials, private session content, user-specific absolute paths, or fabricated benchmark results.
- Keep unrelated working-tree changes intact.

## Review and conduct

Review prioritizes contract correctness, safety, evaluation validity, reproducibility, and narrow scope. By participating, contributors agree to the [Code of Conduct](CODE_OF_CONDUCT.md). Report suspected vulnerabilities through [the security policy](SECURITY.md), not a public issue.
