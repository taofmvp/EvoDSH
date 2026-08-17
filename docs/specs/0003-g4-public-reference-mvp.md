# Spec 0003 — G4 Public Reference MVP

Status: Implemented

Implementation: Complete

Owners: EvoDSH maintainers

Last updated: 2026-08-18

## Summary

G4 turns the completed G1–G3 reference slice into an honest, source-distributed public reference MVP. A contributor can install the pinned dependencies from a clean clone, run one credential-free command, reconstruct the G2 candidate, execute the deterministic G3 paired evaluation, verify that the committed machine report and human summary are current, and inspect the exact compatibility, safety, limitation, license, and governance contracts.

G4 is release engineering around the existing L1 reference slice. It does not convert the synthetic fixture into evidence of real-model coding improvement, production isolation, package-registry stability, or general DeepSeek Harness compatibility.

## Problem and user value

G3 has reproducible artifacts, but the repository is not ready for an external user: the generation command writes tracked evidence, the reference candidate reconstruction depends on test helpers, installation and removal are unsupported, and there is no selected license or basic contribution/security policy. Publishing in that state would make reproduction harder and invite claims stronger than the evidence.

G4 provides a small, reviewable public path whose failure modes are explicit. The project hypothesis remains empirically unvalidated outside the deterministic fixture suite.

## Goals

- Provide a documented source installation path with exact Node.js, pnpm, dependency-lock, and DSH compatibility expectations.
- Provide `pnpm demo` as a read-only, credential-free reconstruction and verification path.
- Fail when regenerated reference evidence differs from committed artifacts.
- Keep artifact generation as a separate, explicit maintainer command.
- Remove public demo dependencies on modules under `tests/`.
- Publish a machine-readable report and a derived human summary whose claims are traceable to the report.
- Select the SPDX `MIT` license and add basic contribution, conduct, security, support, limitation, and uninstallation guidance.
- Add an automated release-readiness check and CI coverage for the declared Node.js release lines.
- Keep all public language aligned with the actual fixture-bounded evidence.

## Non-goals

- Publishing `@evodsh/core` to npm or promising a stable library API.
- A hosted service, binary installer, container image, or system-wide installation.
- A real-model coding benchmark, performance leaderboard, statistical generalization, or cost claim.
- Production filesystem/process isolation, hostile-code execution, credentials, or network-enabled evaluation.
- Automatic promotion, remote lineage storage, or operational deployment of an eligible candidate.
- Broad compatibility claims for DSH versions other than the exact pinned identity.
- L2, L3, or L4 mutation.

## Terminology and scope

- **Public reference MVP**: a source repository that external reviewers can install, run, verify, and inspect; not a production-ready or registry-published package.
- **Demo**: reconstruction and execution of the accepted deterministic G2/G3 fixture profile followed by exact artifact verification.
- **Generation**: an explicit maintainer operation that rewrites committed reference artifacts.
- **Freshness**: byte-equivalent semantic JSON and exact human-summary equality between a fresh execution and committed artifacts.
- **Release-readiness check**: a deterministic local control-plane check for required public files, declared metadata, evidence freshness, documentation links, and obvious private-path/secret leakage.

The candidate mutation surface remains the L1 static composite accepted by Specs 0001 and 0002. G4 scripts, evidence checks, documentation checks, CI, and release metadata are trusted repository control-plane behavior and are not candidate-accessible tools.

## Proposed behavior

### Source installation

The supported public path is a clean source checkout using a Node.js version allowed by `package.json`, pnpm `11.19.0`, and `pnpm install --frozen-lockfile`. The preferred local version remains declared in `.node-version`.

Installation may access the package registry. The demo itself must not require provider credentials, network access, global package installation, the separate DSH source checkout, or writable state outside the repository's ignored build directory.

The package remains `private: true` in G4. Version `0.1.0` denotes the public source MVP and must not be described as an npm release.

### One-command demo

`pnpm demo` must:

1. compile the source and repository scripts with the declared TypeScript configuration;
2. reconstruct the accepted G2 candidate using source-owned reference helpers;
3. execute the accepted G3 deterministic paired evaluation;
4. validate and compare the fresh report with `fixtures/reports/g3-reference-report.json`;
5. derive and compare the human summary with `fixtures/reports/g3-reference-summary.txt`;
6. print a concise summary containing the suite, candidate, integrity, decision, and explicitly fixture-only claim boundary;
7. exit non-zero on execution, validation, identity, or freshness failure.

The command must not rewrite tracked evidence. Generated build output may exist only under ignored `dist/` paths.

### Artifact generation

`pnpm generate:g3-reference` remains the only documented command that rewrites the two committed reference artifacts. It must use the same source-owned candidate reconstruction and evaluation path as the demo. A maintainer regenerates evidence intentionally, reviews the diff, and then runs the full release check.

### Release verification

`pnpm release:check` must run the existing type and behavioral checks, the read-only demo/freshness check, and deterministic repository-readiness checks. The readiness check must fail closed for:

- missing required public/governance documents;
- package version, privacy flag, license, package-manager, or Node.js-engine drift from this spec;
- unresolved local Markdown links in tracked project documentation;
- missing, malformed, or stale reference artifacts;
- user-specific absolute paths or common credential material in committed public evidence and documentation;
- mismatch between the pinned DSH dependency metadata and the recorded compatibility contract.

The leak scan is defense in depth, not a secret scanner warranty. Its scope and patterns must be documented and testable.

### CI

Repository CI must install with the frozen lockfile and run `pnpm release:check` on both declared Node.js release lines. CI proves only that those source checks run in the selected environment; it does not extend DSH or operating-system compatibility claims.

### Public documentation and governance

The public surface must include:

- English and Chinese README entry paths with materially equivalent status and claims;
- source installation, demo, evidence interpretation, troubleshooting, and uninstallation instructions;
- exact DSH compatibility and dependency-lock provenance;
- limitations and non-claims in one owned document linked from the README;
- a security policy that distinguishes vulnerabilities from ordinary bugs and names the private reporting route available on the repository host;
- contribution and project-conduct expectations consistent with the spec-first workflow;
- a changelog entry for the source MVP;
- an MIT `LICENSE` file and package metadata using the SPDX identifier `MIT`.

No contact address, repository URL, benchmark result, compatibility range, support period, or release channel may be invented when the repository does not yet define one.

## Data contracts

G4 introduces no new candidate, evaluation, or lineage schema. The authoritative serialized evidence remains the version-1 G3 `EvaluationReport` from Spec 0002 and its deterministic summary projection.

Freshness comparison validates and materializes the committed JSON through the existing G3 boundary before comparing it with a fresh report. JSON formatting differences alone are not evidence drift; the committed canonical formatting is checked separately when regeneration runs. The text summary must match exactly, including its trailing newline.

Release metadata is drawn from tracked files rather than a second generated manifest:

- `package.json` owns source package version, private status, engines, package manager, and license identifier;
- `pnpm-lock.yaml` owns resolved dependency identity;
- `docs/upstream.md` owns the supported DSH source/dependency evidence;
- the G3 report owns measured fixture results;
- the limitations document owns public non-claims.

## DeepSeek Harness integration

G4 adds no DSH runtime extension point and makes no upstream-core change. Candidate reconstruction and execution continue to use the public rc.6 Context, ToolRuntime, ToolDefinition, ToolResult, plugin, event, and session contracts accepted by Specs 0001 and 0002.

The supported dependency identity remains the exact `0.1.0-rc.6` package set and lockfile digest recorded in `docs/upstream.md`. The local DSH source checkout is optional reference material, not a runtime or demo dependency. Every registered runtime side effect keeps its existing disposer and the demo must settle cleanup before comparing evidence.

## Mutation and safety analysis

- G4 does not expand the allowed L1 mutation language, Primitive Catalog, provider set, path policy, evaluator, curator, or promotion policy.
- The candidate receives no artifact path, expected report, grader, threshold, release metadata, or host release-check capability.
- The demo denies network and credentials by construction of the accepted reference profile; it must not read provider environment variables.
- Release and freshness checks fail closed and cannot turn malformed evidence into success through fallback behavior.
- Public artifacts and docs must not contain real session data, credentials, user home paths, or undisclosed private source material.
- A negative test must prove that stale evidence is rejected, and repository readiness must prove that a private absolute path or credential-shaped fixture is rejected.

This does not establish containment against malicious arbitrary code. The reference candidate language still excludes such code.

## Evaluation plan

G4 does not change Task Capsules, graders, metrics, run order, thresholds, or curator semantics. It re-executes the accepted G3 reference suite and validates the committed evidence.

The only allowed measured statement remains scoped to the named deterministic fixture suite and exact report. The summary must disclose that the candidate was eligible under the fixture policy and that this is not evidence of real-model usefulness, production safety, latency, token, cost, or general performance.

A release check is invalid if it skips any declared run, ignores a freshness mismatch, changes the candidate while retaining the old report, or relies on a modified benchmark/evaluator in the same evidence comparison.

## Observability and provenance

The demo prints stable identifiers and status fields sufficient to locate the committed report: suite id, candidate id, report id, integrity status, curator decision, and claim boundary. It does not emit session content, environment values, or absolute local paths.

Reconstruction provenance remains embedded in the G3 report. The release check records no mutable promotion state and does not edit evidence. CI logs command outcomes but are not a substitute for committed report provenance.

## Failure, promotion, and rollback

Installation, compilation, evaluation, cleanup, validation, freshness, documentation, metadata, or leak-check failure makes `pnpm demo` or `pnpm release:check` exit non-zero as applicable. There is no fallback-to-success or automatic artifact rewrite.

G4 does not automatically promote the eligible fixture candidate. Manual promotion and rollback retain the Spec 0002 lineage contract. Removing the source installation consists of deleting the local checkout and any package-manager cache entries the user independently chooses to remove; the documented commands create no global service, credential, or configuration.

## Compatibility and migration

G4 supports the Node.js release lines declared by `package.json` and pnpm `11.19.0`, against only the exact pinned DSH rc.6 dependency identity. CI must exercise the declared Node.js lines. Other package managers, DSH versions, Windows, registry consumption, and embedding as a stable library API are unverified unless later evidence and an accepted spec say otherwise.

There is no artifact schema migration. A later report schema or broader release channel requires a new accepted spec and explicit migration/compatibility policy.

## Acceptance criteria

- [x] From a clean source checkout, the documented frozen install and `pnpm demo` complete without model credentials or a DSH source checkout.
- [x] The demo reconstructs the source-owned candidate, executes the full G3 reference plan, verifies both committed artifacts, and prints the scoped result.
- [x] The demo makes no tracked-file change, and a stale report or summary causes a non-zero exit.
- [x] The generation command and demo share the same source-owned reconstruction/evaluation path and import no modules under `tests/`.
- [x] `pnpm release:check` covers typecheck, focused behavioral tests, artifact freshness, required public files, Markdown links, pinned metadata, and leak checks.
- [x] Negative tests reject stale evidence, a user-specific absolute path, and credential-shaped committed content.
- [x] CI is configured to run the frozen install and release check on both declared Node.js release lines; no hosted passing run is claimed without host evidence.
- [x] English and Chinese READMEs agree on install/demo commands, current evidence, and limitations.
- [x] Installation, troubleshooting, uninstallation, security, limitations, contribution, conduct, changelog, compatibility, and MIT license information are present and linked.
- [x] No public statement upgrades the deterministic fixture result into a real-model, production-safety, or general-performance claim.

## Test plan

### Unit

- Verify report materialization and semantic equality behavior.
- Verify exact summary freshness and stable demo projection.
- Verify release metadata, required-file, link, private-path, and credential-pattern checks with passing and failing inputs.

### Integration

- Execute the complete read-only demo and compare fresh evidence with committed artifacts.
- Run the artifact generator and prove a following demo succeeds without further evidence changes.
- Run the complete release check from the pinned dependency graph.

### Negative safety/fairness

- Mutate a copied report/summary and prove freshness verification fails.
- Supply a copied documentation/evidence tree containing a home-directory path or credential-shaped value and prove readiness fails without printing the value.
- Preserve the existing unfair-comparison, protected-grader, budget, cleanup, and candidate-capability denial tests.

### Upstream compatibility

- Retain the keyless rc.6 adapter compatibility tests in `pnpm release:check`.
- Verify package/lock metadata and `docs/upstream.md` still identify the exact supported dependency set.

## Documentation impact

- `README.md` and `README.zh-CN.md`: public source setup, demo, evidence, and status.
- `docs/README.md`: current implementation and document map.
- `docs/development.md`: completed G4 gate, release commands, and verification record.
- `docs/upstream.md`: public setup compatibility wording if needed; exact identity remains authoritative.
- `docs/limitations.md`: owned public limitation and non-claim contract.
- `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `CHANGELOG.md`, and `LICENSE`: public governance and release basics.
- `.agents/notes/0005-g4-public-source-and-license.md`: durable release/license boundary.

## Alternatives considered

- Publish to npm in G4. Rejected because the project has no accepted stable consumer API and the package name/repository coordinates are not established.
- Make generation the demo. Rejected because a public verification path should detect stale evidence without silently overwriting it.
- Start G4 with a real provider and coding benchmark. Rejected because it would require new isolation, credential, model-adapter, benchmark, and statistical contracts unrelated to release readiness.
- Use a custom or copyleft license. Not selected for this first downstream reference release; rationale is recorded in Agent Note 0005.

## Open questions

None.

## Revision history

- 2026-08-18 — Accepted the source-distributed public reference MVP, read-only demo, release checks, governance, and claim boundary.
- 2026-08-18 — Implemented the source-owned candidate/runtime reconstruction, shared artifact generation, read-only demo, and stale report/summary rejection.
- 2026-08-18 — Added the MIT license, source setup/removal and limitation contracts, public governance, CI configuration, and fail-closed release-readiness checks.
- 2026-08-18 — Completed clean-clone verification, synchronized public claims, and marked the G4 public source reference MVP implemented.
