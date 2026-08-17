# Security policy

## Supported code

Until release tags and a longer-term support policy exist, security fixes target only the current default branch. The G4 source version remains experimental and carries the limits documented in [Limitations](docs/limitations.md).

## Reporting a vulnerability

Use the repository host's private vulnerability-reporting route when it is available: open the repository's **Security** area and choose **Report a vulnerability**. Include the affected revision, impact, minimal reproduction, required configuration, and whether credentials or private data may be exposed.

If that private route is not visible, contact a maintainer through an already established private channel and ask for a secure reporting path. Do not open a public issue containing an exploitable report, credential, private session, or user-specific path. The project does not publish an email address or response-time promise yet, so this document does not invent one.

Maintainers should acknowledge privately, reproduce without spreading sensitive material, determine affected identities, prepare a fix and regression test, and coordinate disclosure. Public credit is optional and requires the reporter's consent.

## Security-relevant scope

Examples include:

- bypassing the Primitive Catalog, validator, ToolRuntime policy path, or L1 mutation boundary;
- modifying protected graders, curator policy, promotion/rollback state, or evidence while retaining a valid identity;
- privilege, filesystem, process, network, approval, or credential escalation;
- cross-run state leakage, failed disposer cleanup, or unintended private-data retention;
- dependency or release-path compromise that invalidates reproducibility.

A fixture candidate being `eligible` is not itself a security claim. Missing production hostile-code isolation, real-model validation, or support for an unlisted DSH version is a documented limitation unless behavior contradicts the stated boundary.

Do not attach real provider keys or private session transcripts to a report. Use synthetic fixtures and redact irreducible sensitive details.
