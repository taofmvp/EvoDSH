# Development workflow

This document owns the contributor workflow, project gates, and verification expectations. [`AGENTS.md`](../AGENTS.md) contains the short standing orders that apply to every coding session.

## Current state

EvoDSH `0.1.0` is a private-marked public source reference package covering G1, G2, the fixture-only G3 paired-evaluation/lineage slice, G4 release readiness, the deterministic L1 coding control-path closure, and G5 multi-capsule evaluation. A clean clone can run the credential-free demo and release checks. There is no npm release, stable public API, production isolation claim, or real-model benchmark result.

The umbrella [`Spec 0001`](specs/0001-l1-composite-tool-evolution.md) and the G3, G4, coding-closure, and G5 evidence-strengthening contracts are implemented. They remain L1 and deterministic; completion here does not authorize L2/L3/L4 work or broaden the evidence claim.

| Gate | Status |
|---|---|
| G0 documentation foundation | Complete |
| G1 keyless DSH compatibility spike | Complete |
| G2 bounded observer-to-candidate slice | Complete |
| G3 fair paired evaluation | Complete |
| G4 public reference MVP | Complete |
| L1 coding control-path closure | Complete |
| G5 multi-capsule coding evaluation | Complete |

## Development principles

- Build the smallest end-to-end L1 slice before adding framework abstractions.
- Keep the DSH adapter narrow and the control plane outside candidate reach.
- Treat upstream compatibility, safety, evaluation, and documentation as product behavior.
- Prefer deterministic, inspectable mechanisms over prompt-only conventions.
- Stop or pivot when evidence does not support the project thesis.

## Delivery gates

Each gate produces evidence needed by the next one. Later gates must not be used to hide an incomplete earlier gate.

### G0 — Documentation foundation

Exit evidence:

- project boundary and L1 scope are explicit;
- accepted spec, safety, evaluation, and upstream contracts agree;
- broken documentation links are removed;
- no benchmark or implementation claim is presented as completed work.

### G1 — Keyless DSH compatibility spike

Prove, against the pinned DSH identity:

- an external EvoDSH plugin can be loaded without patching DSH core;
- a test composite can register and dispose through the public tool service;
- a nested primitive call re-enters ToolRuntime with propagated execution context;
- native and Code Mode fixtures can be normalized;
- the compatibility test requires no model credential.

If G1 requires a DSH core modification, stop. Record the exact missing capability and propose a separate spec; do not silently weaken the L1 constraint.

G1 passed on 2026-08-17 against the exact `0.1.0-rc.6` dependencies in `pnpm-lock.yaml`, using Node.js `24.19.0` and pnpm `11.19.0`. The spike proves only the listed public surfaces; it does not prove G2 candidate compilation, G3 evaluation, or general compatibility with other DSH versions. Exact evidence is recorded in [`upstream.md`](upstream.md).

Contributor verification for the current spike:

```bash
pnpm install --frozen-lockfile
pnpm check
```

The repository pins the preferred verified Node.js release in `.node-version`; `package.json` declares the supported Node.js release lines. Contributors must activate a matching runtime before treating verification as compatibility evidence.

### G2 — Bounded observer-to-candidate slice

Prove:

- at least one real or consented trajectory contains a repeated, statically composable pattern across multiple sessions;
- the pattern preserves inspectable source evidence;
- the proposer emits only a structured spec;
- unknown capabilities and argument-policy violations are rejected;
- the compiler produces an immutable, disposable candidate.

If no useful static pattern exists, keep the observer/evaluation tooling and reconsider the evolution claim. Do not add adaptive arbitrary code merely to force a demo.

G2 passed on 2026-08-17 using the fixture-only reference profile in [`Spec 0001`](specs/0001-l1-composite-tool-evolution.md#g2-reference-profile). Two maintainer-authored consented logs replay-validate through the pinned DSH `Session` contract and produce one cross-session `fixture_read_text → fixture_count_lines` pattern with source positions. The structured proposer, Catalog/schema/provider checks, path policy, mapper, candidate identity, ToolRuntime execution, fail-fast behavior, context/turn forwarding, collision rejection, and disposal are covered by tests.

Final G2 verification ran `pnpm install --frozen-lockfile` and `pnpm check` with Node.js `24.15.0` (within the declared Node.js 24 support line) and pnpm `11.19.0`: TypeScript passed and Vitest reported 7 test files / 24 tests passed. The preferred `.node-version` remains the Node.js `24.19.0` release used for G1 evidence.

This evidence proves the bounded control path only. The corpus is synthetic, the read primitive is an in-memory fixture, and no task-success or efficiency claim is permitted. G3 must provide isolated baseline/candidate comparison before a candidate can be considered useful or eligible.

### G3 — Fair paired evaluation

The exact fixture-only implementation contract, serialized artifacts, fairness fingerprint, curator thresholds, and lineage state machine are accepted in [`Spec 0002`](specs/0002-g3-paired-evaluation-and-lineage.md).

The completed reference slice validates and content-binds Task Capsules, suites, baseline/candidate descriptors, comparison plans, raw runs, reports, and lineage. It creates fresh disposable in-memory workspaces, resolves protected deterministic graders, retains two alternating pairs, enforces runner-owned budgets and cancellation, executes the compiled G2 candidate through pinned rc.6 ToolRuntime, and supports evaluator-owned eligibility, manual promotion, and exact stored-parent rollback.

The reproducible outputs are [`g3-reference-report.json`](../fixtures/reports/g3-reference-report.json) and [`g3-reference-summary.txt`](../fixtures/reports/g3-reference-summary.txt). Regenerate them with `pnpm generate:g3-reference`; `pnpm check` verifies that the committed artifacts still equal a fresh execution.

Final G3 verification on 2026-08-18 used Node.js `24.15.0` and pnpm `11.19.0`: `pnpm install --frozen-lockfile`, `pnpm generate:g3-reference`, and `pnpm check` passed with 17 test files / 49 tests. The DSH reference checkout remained clean.

Prove:

- baseline and candidate start from equivalent isolated environments;
- deterministic graders determine coding-task success;
- at least one unfair or corrupted comparison is rejected;
- model-visible calls and primitive dispatches are reported separately;
- a safe candidate can be eligible and an unsafe or regressing candidate is rejected;
- lineage and rollback records are reconstructable.

If the candidate produces no predeclared benefit, report the negative result and do not promote it.

The reference candidate is `eligible` only under the deterministic fixture policy. This is pipeline evidence, not evidence of real-model usefulness, production safety, or general performance.

### G4 — Public MVP

The accepted implementation contract is [`Spec 0003`](specs/0003-g4-public-reference-mvp.md). G4 is a source-distributed public reference milestone: it must make the existing deterministic slice installable, runnable, verifiable, and governable without presenting fixture evidence as a real-model benchmark or stable npm package.

The implemented read-only path is `pnpm demo`. It reconstructs the candidate from source-owned reference definitions, executes the deterministic G3, single-capsule coding, and G5 multi-capsule suites, validates all six committed artifacts, and exits non-zero on malformed or stale evidence. `pnpm generate:g3-reference`, `pnpm generate:coding-reference`, and `pnpm generate:coding-multicapsule` are separate explicit maintainer paths that may rewrite their respective artifacts. None of these commands imports test helpers.

The supported source setup and removal path is documented in [`getting-started.md`](getting-started.md), and public claims are bounded by [`limitations.md`](limitations.md). `pnpm release:check` composes type checking, behavioral tests, the demo, and deterministic repository-readiness checks. Repository CI is configured to run the frozen install and release check on Node.js `22.19.0` and `24.19.0`; workflow configuration is not a passing remote-run claim.

Final G4 verification on 2026-08-18 used a separate clean local clone with Node.js `24.15.0` and pnpm `11.19.0`. `pnpm install --frozen-lockfile` and `pnpm release:check` passed; Vitest reported 18 test files / 54 tests, the read-only demo matched both committed artifacts, the release checker resolved 26 Markdown documents, and the DSH lock digest remained `sha256:0d50b920570fac463c19222b46d11fdf7cb72b1a8078a334f8b2d98aa0f2e106`. The clone remained clean. Node.js 22 is covered by the CI configuration but has no claimed hosted pass in this repository state.

G4 completes public source reproducibility and governance. The later Spec 0004 slice closes the umbrella code/control-path criterion without changing G4's historical scope.

Release readiness requires:

- a one-command or otherwise minimal documented demo path;
- a small reproducible demo suite;
- a machine-readable report and derived human summary;
- exact DSH compatibility information;
- installation, security, limitations, and uninstallation documentation;
- a selected license and repository governance basics;
- public claims that match published artifacts exactly.

Community promotion is appropriate only after G4. A short demo should show the problem, candidate, fair comparison, and rejection safeguards—not only generated code.

### L1 coding control-path closure

[`Spec 0004`](specs/0004-l1-coding-capsule-closure.md) adds one maintainer-authored TypeScript metadata-maintenance capsule. The baseline dispatches read, count, and trusted exact-replace primitives as three model-visible calls; the candidate uses the existing read-and-count composite plus the same exact replace, so both arms perform three primitive dispatches while the candidate makes two model-visible calls. A protected grader independently recomputes the source line count and requires the complete edited metadata file and exact actor-result shape.

The reproducible outputs are [`l1-coding-reference-report.json`](../fixtures/reports/l1-coding-reference-report.json) and [`l1-coding-reference-summary.txt`](../fixtures/reports/l1-coding-reference-summary.txt). Regenerate them only for an intentional reviewed change with `pnpm generate:coding-reference`; `pnpm demo` and `pnpm release:check` fail when committed coding evidence is malformed or stale.

Final code-closure verification on 2026-08-18 used a separate clean local clone with Node.js `24.15.0` and pnpm `11.19.0`. `pnpm install --frozen-lockfile` and `pnpm release:check` passed; Vitest reported 20 test files / 61 tests, both report pairs matched fresh execution, the release checker resolved 28 Markdown documents, and the DSH lock digest remained `sha256:0d50b920570fac463c19222b46d11fdf7cb72b1a8078a334f8b2d98aa0f2e106`. The clone remained clean. Node.js 22 remains CI-configured but has no claimed hosted pass.

This closes implementation, not external validity. The actor is deterministic, the workspace is in memory, the task count is one, and no real model or untrusted generated code runs.

### G5 — Multi-capsule deterministic evaluation

[`Spec 0005`](specs/0005-l1-multicapsule-coding-evaluation.md) reuses the exact Spec 0004 candidate, runtime, grader, budgets, baseline, and curator over three content-bound coding workspaces. The source matrix has 1/3/5 lines, covers LF and CRLF inputs without trailing newlines, and labels the third task as a qualified post-candidate holdout. Two repetitions retain 12 runs in exact alternating order.

The [G5 machine report](../fixtures/reports/l1-coding-multicapsule-report.json) and [derived summary](../fixtures/reports/l1-coding-multicapsule-summary.txt) record six successes per arm, baseline/candidate `modelVisibleToolCalls` means of 3/2, equal `primitiveDispatches` means of 3, both validation/holdout splits, and a valid/eligible decision. Regenerate them only with `pnpm generate:coding-multicapsule` for an intentional reviewed change.

Final G5 verification on 2026-08-18 used a separate clean local clone with Node.js `24.15.0` and pnpm `11.19.0`. `pnpm install --frozen-lockfile` and `pnpm release:check` passed; Vitest reported 22 test files / 67 tests, all three report pairs matched fresh execution, the release checker resolved 30 Markdown documents, and the DSH lock digest remained `sha256:0d50b920570fac463c19222b46d11fdf7cb72b1a8078a334f8b2d98aa0f2e106`. The clone remained clean. Node.js 22 remains CI-configured but has no claimed hosted pass.

The holdout qualifies construction provenance for this already fixed candidate; it is committed and public, so it is not a secret benchmark. Three deterministic tasks still do not establish real-model usefulness or statistical generalization.

## Spec-first change workflow

For each non-trivial change:

1. Find the accepted spec that owns the behavior.
2. If it is missing, create a draft using [`specs/TEMPLATE.md`](specs/TEMPLATE.md).
3. Resolve goals, non-goals, data and integration contracts, safety, evaluation, acceptance criteria, and tests.
4. Mark the spec accepted through maintainer review.
5. Implement only the accepted scope.
6. Add focused positive, failure, and negative-safety tests.
7. Update the owning reference documents.
8. Record durable rationale in an Agent Note when alternatives matter.
9. Run the narrowest relevant verification and record exactly what ran.

See [`specs/README.md`](specs/README.md) for status semantics.

## Planned repository shape

The exact package layout is not yet accepted. A likely shape is shown only to establish ownership:

```text
packages/
  dsh-adapter/          # DSH-specific APIs and compatibility tests
  observer/             # normalized trajectories and sequence mining
  composite/            # spec validation and deterministic compiler
  evaluation/           # Task Capsule runner, reports and curator
  lineage/              # immutable identities, promotion and rollback
fixtures/
  sessions/             # synthetic/redacted event fixtures
  capsules/             # versioned demo tasks
reports/                # committed reproducible example output
```

Do not create all packages preemptively. The first implementation should use the fewest packages needed for the current vertical slice.

## Upstream development setup

The DSH source checkout is a reference and compatibility target, not a vendored EvoDSH source dependency.

```text
workspace/
  deepseek-harness/   # pinned upstream inspection/test checkout
  EvoDSH/             # independent downstream repository
```

Normal runtime dependencies should use pinned published packages when they expose the required public API. Compatibility metadata additionally records the exact upstream commit used for source inspection and tests.

Never edit the reference checkout as a normal EvoDSH implementation step.

## Change ownership

| Change | Required owners |
|---|---|
| Public positioning or roadmap | `README.md`, translated README where maintained |
| Component/data flow | `architecture.md` |
| DSH API/version assumption | `upstream.md`, active spec, compatibility test |
| Mutation capability or candidate behavior | active spec, `safety.md` |
| Task Capsule, grader, metric or promotion semantics | active spec, `evaluation.md` |
| Durable trade-off | Agent Note |

Do not copy detailed contracts across files. Update the owner and link from summaries.

## Verification expectations

Once implementation exists, select the narrowest commands that prove the change. The initial toolchain commands will be defined with the package setup; do not invent passing command names in documentation before they exist.

Minimum categories are:

- formatting and Markdown/link checks for documentation;
- typecheck and focused unit tests for domain changes;
- negative safety tests for mutation-boundary changes;
- fairness-rejection tests for evaluation changes;
- keyless adapter compatibility tests for DSH integration changes;
- the reference suite only when behavior or claims change.

Report exact commands and results. “Tests pass” without the command and scope is insufficient.

## Evidence and claim levels

Use language that matches the strongest available evidence:

| Evidence | Allowed statement |
|---|---|
| Design document only | “designed,” “planned,” “specified” |
| Unit/integration test | “implemented and tested against…” |
| Reproducible demo report | “on suite X, candidate Y produced…” |
| Broader validated benchmark | only the claim supported by that methodology |

Never describe an acceptance criterion, illustrative number, or target as a measured result.

## Pull request / change checklist

- [ ] The change is owned by an accepted spec or is genuinely trivial.
- [ ] The implementation does not exceed the spec's mutation level.
- [ ] Serialized/untrusted data is validated at entry.
- [ ] Runtime effects have a disposer.
- [ ] Safety and evaluation controls remain outside candidate reach.
- [ ] Tests include relevant failure and denial behavior.
- [ ] DSH identity and compatibility assumptions are explicit.
- [ ] Owning docs and translation are updated.
- [ ] Claims are backed by artifacts.
- [ ] Verification commands and results are recorded.

## Definition of done

A non-trivial change is complete only when its spec, implementation, tests, evaluation evidence where required, safety implications, documentation, and upstream assumptions agree. Near-complete framework scaffolding is not a substitute for one working vertical slice.
