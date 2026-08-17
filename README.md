# EvoDSH

> **The model does not get smarter. The harness gets better—only when evaluation proves it.**

EvoDSH is an independent downstream extension and evolution control layer for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness). It learns from agent trajectories, proposes bounded composite tools, and uses reproducible evaluation to decide whether a candidate is eligible for manual promotion.

EvoDSH does not fine-tune model weights and is not a DeepSeek Harness source fork.

[中文说明](README.zh-CN.md)

## Project status

**G4 public source reference MVP is complete. No real-model or production benchmark result exists yet.**

The `0.1.0` source milestone covers the bounded path from consented DSH trajectories through candidate materialization, fresh-workspace paired execution, deterministic grading, fairness-checked reporting, manual promotion, and exact parent rollback. It adds a supported source setup, a read-only one-command demo, evidence-freshness and release checks, governance basics, and an MIT license. The package remains `private: true`: this is not an npm release or stable library API.

The committed [G3 machine report](fixtures/reports/g3-reference-report.json) and [derived summary](fixtures/reports/g3-reference-summary.txt) use a deterministic fixture actor and in-memory primitives. Their `eligible` decision proves the named fixture control path only—not production isolation, a coding benchmark, or real-agent performance improvement. Read [the limitations](docs/limitations.md) before interpreting the evidence.

G1 passed against the published DeepSeek Harness `0.1.0-rc.6` package family, pinned by exact versions and lockfile integrity, on Node.js `24.19.0`. The local `rc.5` source commit `47f943859bef60e4160492346772ded9b24f765a` remains an API design reference, not the identity of the tested runtime artifact. See [DSH integration](docs/upstream.md) for the exact scope and source/package identity gap.

## Run the reference demo

Use Node.js 22 or 24 as constrained by `package.json` and pnpm `11.19.0`:

```bash
pnpm install --frozen-lockfile
pnpm demo
```

After dependency installation, the demo needs no model credentials, network access, or separate DSH source checkout. It reconstructs the accepted candidate, executes the complete deterministic paired suite, and fails if the committed report or summary is stale.

Run all release controls with:

```bash
pnpm release:check
```

See [Getting started](docs/getting-started.md) for prerequisites, troubleshooting, artifact regeneration, and uninstallation.

## The problem

Agent sessions contain repeated, expensive sequences: inspect a file, inspect a diff, run a typecheck, run focused tests, and report the result. Today those sequences usually disappear into history or are converted into unreviewed prompt/code changes.

EvoDSH tests a narrower approach:

```text
Observe real trajectories
  → find repeated, statically composable sequences
  → propose a typed CompositeToolSpec
  → validate capabilities and arguments
  → materialize an immutable DSH candidate
  → run baseline and candidate on equivalent tasks
  → reject, mark inconclusive, or allow manual promotion
```

The governing rule is:

> **No evaluation, no evolution.**

## What makes EvoDSH different

- **DSH-native, not a fork.** Runtime integration uses public tool, event, session, plugin, profile, and patch mechanisms.
- **A control plane, not just one plugin.** DSH-facing plugins run inside the harness; evaluation, curation, lineage, and promotion remain outside candidate reach.
- **Bounded mutation first.** L1 candidates compose cataloged primitives through a finite structured specification, not arbitrary generated TypeScript.
- **Policy-preserving execution.** Every primitive step re-enters DSH ToolRuntime; candidates may not bypass it with direct filesystem, process, or network APIs.
- **Fair comparison.** Historical trajectories generate hypotheses. Equivalent isolated Task Capsules evaluate them.
- **Honest metrics.** Model-visible calls and actual primitive dispatches are counted separately.
- **Reproducible lineage.** A candidate, report, promoted baseline, and rollback parent have explicit immutable identities.

## System boundary

```text
DeepSeek Harness runtime
  Agent / Session / ToolRuntime / policy / providers
                     ↑
  EvoDSH observer and composite-tool plugins
                     │
                     ↓
EvoDSH trusted control plane
  miner / proposer / validator / evaluator / curator
  Primitive Catalog / lineage / promotion / rollback
```

DSH remains responsible for runtime policy, approval, guards, configured sandbox-backed providers, and plugin lifecycle. EvoDSH remains responsible for mutation proposals and the external evidence required to accept or reject them.

See [Architecture](docs/architecture.md) and [DSH integration](docs/upstream.md).

## L1 MVP

The first release supports **L1 Composite Tool Evolution only**.

| Level | Evolution target | v0 status |
|---|---|---|
| L1 | Repeated primitive sequences → bounded composite tools | Active MVP |
| L2 | Context retrieval, compression, reuse, representation | Roadmap only |
| L3 | Planning, routing, scheduling, agent-loop policy | Research only |
| L4 | Profile-wide/global composition | Experimental idea |

An L1 composite is a finite sequential program over allowlisted primitives. It may assemble arguments from typed inputs, literals, and direct prior-step outputs. It may not contain loops, recursion, arbitrary expressions, dynamic tool names, model calls, or open-ended branching.

This means an adaptive sequence such as “edit, read the compiler error, reason, and edit again” may be useful discovery evidence but is not automatically compilable in v0.

### Illustrative demo shape

The following describes the intended interaction, not a measured result:

```text
Repeated static pattern detected
read_file → inspect_diff → typecheck_package → test_package

Candidate proposed
verify_package_change(path, package)

Paired evaluation
same Task Capsules, isolated workspaces, pinned runtime/model/grader identities

Report
task success
model-visible tool calls
primitive dispatches
tokens and duration where available
safety and fairness checks

Decision
eligible / rejected / inconclusive
```

Any result number published here must name and match a committed reproducible report. The current G3 fixture report remains pipeline evidence rather than a benchmark claim.

## v0 non-goals

EvoDSH v0 does not:

- claim general autonomous or recursive self-improvement;
- modify model weights;
- modify DSH core or its agent loop;
- generate arbitrary candidate source code;
- evolve context, policy, approval, sandbox, evaluator, grader, curator, credentials, or promotion thresholds;
- treat a dynamic in-process plugin as a malicious-code sandbox;
- use historical transcript replay as proof of improvement;
- automatically promote candidates;
- claim statistical generality from a small demo suite.

## Safety and evaluation

The proposer and candidate are untrusted. The Primitive Catalog, validator/compiler, Task Capsules, evaluator, graders, curator, lineage, promotion, and rollback logic are protected controls.

A candidate is rejected or marked inconclusive when capabilities cannot be proven, schemas drift, artifacts do not match their identity, starting environments differ, protected evaluation inputs change, or required evidence is missing.

Read the [Safety contract](docs/safety.md) and [Evaluation contract](docs/evaluation.md).

## Delivery gates

1. **Documentation foundation — complete** — consistent scope, contracts, and honest status.
2. **Keyless DSH spike — complete** — external plugin load, register/dispose, nested dispatch, event normalization, no core patch.
3. **Observer-to-candidate slice — complete** — consented repeated static pattern, structured proposal, trusted validation, immutable candidate.
4. **Paired evaluation — complete** — equivalent fixture environments, deterministic graders, unfair-comparison rejection, report integrity, manual promotion, and rollback.
5. **Public source reference MVP — complete** — clean-clone setup, read-only demo, reproducible evidence checks, compatibility/security/limitation docs, governance, MIT license, and claim review.

The project should stop or pivot rather than widen the mutation surface if the keyless integration requires a core patch, no useful static pattern exists, or candidates cannot demonstrate a predeclared benefit.

See [Development workflow](docs/development.md).

## Documentation

Start at [docs/README.md](docs/README.md). AI coding agents must also read [AGENTS.md](AGENTS.md).

- [Architecture](docs/architecture.md)
- [Development workflow](docs/development.md)
- [Getting started](docs/getting-started.md)
- [Limitations and non-claims](docs/limitations.md)
- [Evaluation contract](docs/evaluation.md)
- [Safety contract](docs/safety.md)
- [DeepSeek Harness integration](docs/upstream.md)
- [Specification process](docs/specs/README.md)
- [L1 MVP specification](docs/specs/0001-l1-composite-tool-evolution.md)
- [G3 paired-evaluation specification](docs/specs/0002-g3-paired-evaluation-and-lineage.md)
- [G4 public reference MVP specification](docs/specs/0003-g4-public-reference-mvp.md)
- [Contributing](CONTRIBUTING.md) and [security policy](SECURITY.md)
- [Agent Notes](.agents/notes/README.md)

## Initial success criterion

On a reproducible coding suite, EvoDSH must discover at least one repeated static pattern from real or consented trajectories, materialize a bounded candidate without modifying DSH core, compare it fairly with the baseline, reject an unsafe or invalid comparison, and produce a reviewable accept/reject result with lineage and rollback metadata.

This criterion is a target until an evaluation artifact proves it.

## License

EvoDSH is available under the [MIT License](LICENSE). DeepSeek Harness and other dependencies retain their own licenses and are not relicensed by EvoDSH.
