# EvoDSH documentation

This directory is the entry point for EvoDSH design and development documentation.

## Current truth

EvoDSH has completed G1 compatibility, the fixture-only G2 observer-to-candidate slice, the fixture-only G3 paired-evaluation/lineage slice, the G4 public source reference package, and the deterministic L1 coding control-path closure. A clean clone can run the credential-free demo and release checks. There is still no stable public API, npm release, production isolation claim, or real-model benchmark result.

Document language must preserve that distinction:

- **accepted** means intended behavior is approved;
- **implemented** requires satisfied acceptance criteria and recorded verification;
- **measured** requires a reproducible evaluation artifact.

## Read by task

| If you are... | Read |
|---|---|
| Understanding the project | [`../README.md`](../README.md), [`architecture.md`](architecture.md) |
| Starting implementation | [`../AGENTS.md`](../AGENTS.md), [`development.md`](development.md), active spec |
| Installing or running the demo | [`getting-started.md`](getting-started.md), [`limitations.md`](limitations.md) |
| Changing DSH integration | [`upstream.md`](upstream.md), [`architecture.md`](architecture.md), active spec |
| Changing benchmark/evaluation | [`evaluation.md`](evaluation.md), active spec |
| Changing mutation or promotion safety | [`safety.md`](safety.md), active spec |
| Designing a feature | [`specs/README.md`](specs/README.md), [`specs/TEMPLATE.md`](specs/TEMPLATE.md) |
| Recording durable rationale | [`../.agents/notes/README.md`](../.agents/notes/README.md) |

## Document ownership

Each durable fact has one primary home:

- `README.md`: public positioning, current status, visible scope and roadmap.
- `AGENTS.md`: concise standing orders for contributors and coding agents.
- `architecture.md`: system boundary, components, data flow, runtime/control-plane split.
- `development.md`: delivery gates, contributor workflow, verification and release readiness.
- `getting-started.md`: supported source installation, demo, troubleshooting and uninstallation.
- `limitations.md`: public evidence, safety, integration, distribution and support non-claims.
- `evaluation.md`: Task Capsules, fairness, graders, metrics, reports and claim rules.
- `safety.md`: trust domains, mutation/protected surfaces, capability and data safety.
- `upstream.md`: DSH identity, APIs, adapter contract and core-patch policy.
- `specs/`: intended feature behavior, acceptance criteria and test plans.
- `.agents/notes/`: durable rationale, alternatives and consequences.

Do not copy detailed rules into several documents. Put the contract in its owner and link to it elsewhere.

## Current implementation target

The umbrella [`Spec 0001 — L1 Composite Tool Evolution MVP`](specs/0001-l1-composite-tool-evolution.md) and its implementation contracts—[`Spec 0002 — G3 Paired Evaluation and Lineage`](specs/0002-g3-paired-evaluation-and-lineage.md), [`Spec 0003 — G4 Public Reference MVP`](specs/0003-g4-public-reference-mvp.md), and [`Spec 0004 — L1 Coding Capsule Closure`](specs/0004-l1-coding-capsule-closure.md)—are implemented. The active evidence-strengthening contract is [`Spec 0005 — L1 Multi-Capsule Coding Evaluation`](specs/0005-l1-multicapsule-coding-evaluation.md); acceptance authorizes implementation but is not measured evidence.

The umbrella implementation state is **Complete at the code/control-path level**. The coding evidence is a single maintainer-authored deterministic in-memory fixture, so the following boundaries still apply:

- L2/L3/L4 remain labels for possible future work;
- examples without linked artifacts remain illustrative;
- no production performance, isolation, or general safety result should be claimed from fixture evidence;
- the supported distribution remains the documented source checkout, not a registry package.

## Foundational decisions

The current foundation records seven durable decisions:

1. [`EvoDSH is a downstream extension plus external trusted control plane`](../.agents/notes/0001-downstream-extension-and-control-plane.md).
2. [`L1 uses static composites validated against a trusted Primitive Catalog`](../.agents/notes/0002-static-composites-and-primitive-catalog.md).
3. [`G2 uses a fixture-only reference Catalog and does not auto-admit production filesystem tools`](../.agents/notes/0003-g2-reference-catalog.md).
4. [`G3 uses a keyless deterministic reference evaluator without claiming production sandboxing or model performance`](../.agents/notes/0004-g3-reference-evaluation-boundary.md).
5. [`G4 is an MIT-licensed public source reference, not a registry package or benchmark claim`](../.agents/notes/0005-g4-public-source-and-license.md).
6. [`L1 coding closure uses a protected source invariant without arbitrary code execution or edit admission`](../.agents/notes/0006-coding-closure-without-code-execution.md).
7. [`Multi-capsule deterministic evidence precedes real-provider and sandbox expansion`](../.agents/notes/0007-multicapsule-before-real-model.md).

Changing any of these decisions requires an accepted spec and a new or superseding Agent Note.

## Terminology

- **Primitive**: an existing DSH tool explicitly admitted by the trusted Primitive Catalog.
- **Composite**: an EvoDSH-owned model-visible tool that sequentially dispatches primitives through DSH ToolRuntime.
- **Candidate**: one immutable proposed composite artifact under evaluation.
- **Baseline**: the exact harness extension set against which a candidate is compared.
- **Task Capsule**: a versioned definition of equivalent task starting conditions and graders.
- **Eligible**: passed the configured curator policy; not yet promoted.
- **Promotion**: manual change of the active EvoDSH baseline.
- **Trajectory**: normalized observations used for discovery, not performance proof.

## Documentation quality checks

Before calling a documentation change complete:

- all relative links resolve;
- accepted/implemented/measured states are not conflated;
- examples are labeled and contain no fabricated result;
- the English and Chinese public README tell the same material story;
- a detailed fact has one owner;
- the active spec, architecture, safety, evaluation, and upstream contracts do not contradict one another.
