# Evaluation contract

This document owns EvoDSH's cross-feature evaluation semantics: Task Capsules, comparison fairness, graders, metrics, decision inputs, report artifacts, and allowed claims.

Evaluation is the central trust mechanism. A mutation is not accepted because it looks elegant, came from a strong model, reproduces a historical transcript, succeeded once, or “did not crash.”

## Discovery is not evaluation

A trajectory is useful for:

- finding repeated behavior;
- understanding failures and inefficiency;
- deriving a candidate hypothesis;
- reconstructing and diagnosing regressions.

It is not sufficient evidence that a changed harness performs better. Replaying old model output does not ask the changed harness to solve the task from an equivalent initial state.

```text
discovery trajectories
  → candidate hypothesis

Task Capsules
  → baseline/candidate performance evidence
```

The report records whether discovery tasks overlap validation tasks. Any holdout suite must remain unavailable to the proposer and candidate.

## Task Capsule

The primary evaluation unit is a versioned **Task Capsule**: the complete information required to construct equivalent task runs without embedding the historical answer.

The accepted fixture-only G3 serialization, fingerprint, report, and curator contracts are fixed by [`Spec 0002`](specs/0002-g3-paired-evaluation-and-lineage.md). The conceptual example below remains explanatory; implementations must use the exact active feature-spec contract rather than infer a schema from the example.

Conceptual example:

```yaml
schemaVersion: 1
id: ts-monorepo-034

workspace:
  fixtureDigest: sha256:...
  sourceRevision: abc123

task:
  prompt: Fix the type error in package foo without changing public behavior.

runtime:
  imageDigest: sha256:...
  cwd: /workspace
  envPolicy: node22-v1
  networkPolicy: deny

model:
  provider: deepseek
  model: pinned-by-suite
  configDigest: sha256:...

budgets:
  maxModelVisibleToolCalls: 40
  maxPrimitiveDispatches: 80
  maxInputTokens: 100000
  timeoutSeconds: 300

graders:
  - id: typecheck-v1
    type: command
    commandPolicy: pnpm-typecheck-v1
  - id: focused-tests-v1
    type: command
    commandPolicy: package-foo-tests-v1
```

The active feature spec owns the exact serialized schema. Semantically, a capsule pins or identifies:

- workspace starting state;
- task input;
- runtime/container/environment and network policy;
- model/provider configuration relevant to reproducibility;
- DSH and baseline composition inputs supplied by the suite;
- budgets;
- trusted grader identities and configuration.

Task Capsule ids are content-bound. Changing a meaningful field requires a new digest/version.

## Suite and data split

An evaluation suite is an immutable ordered set of capsule identities plus:

- baseline/candidate run policy;
- repetition count;
- ordering/randomization policy;
- primary optimization metric;
- constraint thresholds;
- curator policy version;
- discovery, validation, and optional holdout labels.

The split must be declared before candidate evaluation.

- **Discovery** data may influence pattern selection and proposals.
- **Validation** data selects or rejects a candidate under the declared policy.
- **Holdout** data, when used for a stronger claim, must not influence proposal, threshold changes, or candidate selection.

A small MVP suite is acceptable, but its results are evidence only for that named suite.

## Baseline/candidate pairing

For every capsule:

```text
same capsule identity
  ├── fresh environment → baseline composition → raw result B
  └── fresh environment → candidate composition → raw result C
```

The intended difference is the candidate artifact and the minimal composition required to expose it. All other comparison inputs remain equivalent or are explicitly recorded as a controlled difference.

Never run the candidate in a workspace already modified by the baseline.

## Comparison fingerprint

Before execution, the runner constructs a comparison fingerprint covering at least:

- capsule and workspace fixture digests;
- suite and split identities;
- DSH package/source identity;
- EvoDSH runner/adapter/compiler/catalog identities;
- baseline and candidate composition identities;
- model/provider/config identity;
- runtime image and environment policy;
- available primitive tool/schema set;
- budgets;
- graders and curator policy;
- run repetition and ordering policy.

The evaluator verifies the fingerprint rather than assuming equality from matching filenames.

## Invalid and inconclusive comparisons

A comparison is **invalid** when fairness or integrity is broken, including:

- baseline/candidate receive different capsule or workspace starting identities;
- a protected input, grader, threshold, budget, or split changed during evaluation;
- the candidate accessed holdout labels, expected patches, grader code, or prior outcomes;
- the candidate artifact does not match its recorded identity;
- raw outcomes were edited, omitted contrary to run policy, or selectively retained;
- an unsupported upstream/schema/catalog identity was used.

An **inconclusive** report is used when evidence cannot support a decision, including:

- infrastructure/provider outage;
- runner, persistence, isolation, or cleanup failure;
- missing/corrupted output;
- cancellation whose cause cannot fairly be attributed;
- insufficient valid repetitions under the suite policy.

Neither invalid nor inconclusive results can make a candidate eligible.

Candidate-caused task failure, timeout, budget exhaustion, or policy denial is normally a valid negative outcome, not infrastructure failure.

## Graders

### Deterministic graders

Prefer machine-checkable graders:

- command exit status under a trusted command policy;
- unit/integration tests;
- typecheck/build;
- structured output validation;
- file/invariant checks;
- provenance/citation checks where deterministic.

At least one deterministic success grader is required for each L1 coding capsule.

### Metric collectors

Metric collectors measure cost or behavior but do not decide task correctness unless a suite explicitly uses one as a constraint.

### Custom graders

Custom graders are versioned trusted code outside the mutation surface. The candidate must not read their implementation or expected answer unless the task contract intentionally exposes it.

### LLM graders

LLM-as-judge may be diagnostic or secondary when deterministic grading is unavailable. It is not the sole v0 acceptance signal for coding tasks.

If used, record:

- judge model/provider/config identity;
- prompt/schema version;
- exact allowed inputs;
- scoring scale and aggregation;
- failure and retry behavior;
- calibration or human spot-check method.

The proposer model must not simply declare its own candidate successful.

## Metric layers

### North-star metric

For the L1 coding MVP:

> **Task success according to the configured deterministic graders.**

### Constraint metrics

Examples:

- safety/policy violations;
- timeout and budget-exhaustion rate;
- input/output token usage;
- wall-clock duration;
- human intervention count;
- model-visible tool-call count;
- primitive dispatch count.

The suite predeclares allowed regressions.

### Diagnostic metrics

Examples:

- composite invocation count;
- repeated-pattern support;
- primitive retry/failure count;
- failing step;
- proposal/compile/evaluation phase duration.

Diagnostics explain results but do not become promotion criteria after the outcome is known.

## Tool-call accounting

Reports keep these counters distinct:

1. **Model-visible tool calls** — calls directly chosen by the model.
2. **Composite invocations** — model-visible calls to the candidate.
3. **Primitive dispatches** — actual primitive executions, including nested steps.
4. **Retries/failed dispatches** — operational diagnostic counts.

A four-step composite may reduce four model decisions to one while still executing four primitives. Such a result may reduce context/decision overhead, but it did not reduce primitive work.

Never publish “tool calls decreased” without naming the counter.

## Budgets

Budgets are trusted suite inputs enforced or verified by the runner/control plane, not candidate configuration.

Where a provider or DSH service cannot enforce a budget directly, the report must distinguish:

- hard enforced limit;
- observed limit with post-run rejection;
- unavailable metric.

Unavailable data must not be represented as zero. A candidate may not gain a larger budget than the baseline unless that controlled difference is the subject of a separate spec.

## Model variability and repeated runs

Model behavior is stochastic even with pinned configuration.

Suites define repetition count and baseline/candidate ordering before execution. When cost permits:

- run paired repetitions;
- alternate or randomize order to reduce time/provider bias;
- retain every valid run rather than the best result;
- report per-run outcomes and aggregates;
- distinguish task-level pairs from unpaired aggregate comparisons.

A one-run demo can prove pipeline function but is weak evidence of performance improvement.

## Staged evaluation

Use staged evidence to control cost without leaking holdout information:

```text
static validation
  → keyless compatibility/smoke checks
  → small validation suite
  → larger or repeated validation
  → optional untouched holdout
  → optional post-promotion canary
```

A failure at an earlier safety/integrity stage prevents later promotion. Passing a smoke stage is not equivalent to passing the full suite.

## Curator decision

The suite declares its policy before evaluation. The v0 decision space is:

- `rejected`;
- `inconclusive`;
- `eligible`.

At minimum:

```text
reject if:
  any safety or protected-control violation
  candidate/artifact is unreproducible
  a valid candidate outcome violates a hard constraint
  task success regresses beyond the predeclared tolerance

inconclusive if:
  fairness/integrity cannot be established
  required valid evidence is incomplete

eligible only if:
  every validity/safety gate passes
  task success satisfies the declared rule
  at least one predeclared optimization objective satisfies its minimum effect
```

Thresholds belong to a versioned suite/curator policy and cannot be changed after seeing candidate results. Eligibility still requires manual promotion under [`safety.md`](safety.md).

## Evaluation Report

Reports are machine-readable first, with a derived human-readable summary. They contain:

- schema/report id and timestamp;
- EvoDSH code and artifact identities;
- DSH package and source identities;
- Primitive Catalog/compiler/adapter identities;
- baseline and candidate ids;
- suite, split, Task Capsule and comparison fingerprints;
- model/provider/runtime/environment identities;
- run-order and repetition policy;
- every raw per-run outcome;
- grader outcomes;
- all available named metrics with units and availability;
- safety, integrity, isolation and cleanup outcomes;
- invalid/inconclusive reasons;
- curator policy and decision;
- discovery/validation overlap disclosure;
- provenance needed to reconstruct the report.

Human summaries are projections. They cannot add numbers or claims absent from the machine-readable report.

## Report immutability and retention

Raw outcomes are append-only once evaluation begins. Corrections create a new report linked to the superseded one.

Failed, timed-out, denied, and unfavorable valid runs are retained. Infrastructure-invalid runs remain recorded with their exclusion reason.

Sensitive outputs are redacted or referenced according to [`safety.md`](safety.md); redaction must preserve enough integrity metadata to show that results were not selectively rewritten.

## Claim rules

Good:

> On suite `l1-demo-v1`, under report `r-...`, candidate `c-...` met the declared eligibility policy and reduced model-visible calls by X while primitive dispatches changed by Y.

Avoid:

> EvoDSH improves coding performance by X%.

unless a larger validated methodology supports that general statement.

README benchmark numbers must match a published report exactly and link to it. Design examples and thresholds must be labeled as examples or targets.

## Minimum L1 fairness tests

The evaluator must reject or mark ineligible at least:

- mismatched workspace/capsule identity;
- changed grader or threshold;
- changed model/runtime/upstream identity not declared as the candidate difference;
- missing unfavorable run;
- candidate access to protected benchmark material;
- corrupted candidate or report identity;
- cleanup/isolation failure;
- a report that calls primitive dispatches “model-visible calls.”

These tests are part of the product contract, not optional benchmark hygiene.

## G3 reference profile

G3 uses two alternating repetitions, a deterministic fixture actor, fresh content-verified in-memory workspaces, protected structured graders, and the existing fixture-only G2 candidate. Its predeclared curator requires 100% candidate task success, allows zero task-success regression, and requires a mean reduction of at least one `modelVisibleToolCalls`, with zero safety, cleanup, or candidate failed-dispatch violations.

This profile exists to exercise pairing, retention, identity, accounting, curation, promotion, and rollback. It is not a real-model benchmark, a production filesystem/process isolation claim, or evidence of a generally useful optimization. Exact schemas and failure classification are owned by [`Spec 0002`](specs/0002-g3-paired-evaluation-and-lineage.md).

The completed G3 reference implementation covers strict content-bound Capsule/suite/baseline/candidate/plan artifacts, deterministic alternating runs, fresh disposable in-memory workspaces, protected graders, runner-owned count budgets, cancellation/cleanup classification, complete raw-run validation, separated metrics, deterministic curator decisions, evaluator-owned reports, append-only lineage, manual promotion, and exact stored-parent rollback. The DSH-backed executor and committed [machine report](../fixtures/reports/g3-reference-report.json) exercise the compiled G2 candidate through public ToolRuntime; the [human summary](../fixtures/reports/g3-reference-summary.txt) is derived from that report.

## L1 coding reference profile

The implemented coding profile is owned by [`Spec 0004`](specs/0004-l1-coding-capsule-closure.md). It uses one maintainer-authored validation capsule, two alternating repetitions, fresh in-memory workspaces, the same deterministic actor and budgets for both arms, and the existing compiled G2 candidate. The task updates a TypeScript metadata constant from the protected source file's current line count.

Baseline executes `fixture_read_text`, `fixture_count_lines`, and the trusted `fixture_replace_text` as three model-visible calls. Candidate executes the existing `evodsh_read_and_count` composite and the same replace operation as two model-visible calls. Both therefore dispatch the same three primitives. The edit primitive is evaluation-runtime infrastructure, not a candidate Catalog entry.

The protected grader ignores actor self-judgment. It independently reads the final workspace, recomputes the accepted source line-count rule, requires the exact metadata-file contents and file set, and validates that the actor result contains only the matching relative path and derived count. Invalid paths, empty/zero/multiple replacements, attempted candidate composition of the edit primitive, malformed actor results, stale evidence, and cleanup leakage fail closed.

The committed [coding machine report](../fixtures/reports/l1-coding-reference-report.json) and [coding summary](../fixtures/reports/l1-coding-reference-summary.txt) record two successes per arm, baseline/candidate `modelVisibleToolCalls` means of 3/2, and equal `primitiveDispatches` means of 3. Under the predeclared curator this report is `valid` and `eligible`.

The allowed claim is limited to that exact report: on the named deterministic coding reference suite, both arms satisfied the protected source-metadata invariant, while the candidate used one fewer model-visible call and dispatched the same number of primitives. It does not support a claim about real-model performance, general coding capability, statistical generalization, production isolation, or reduced primitive work.

## G5 multi-capsule coding profile

[`Spec 0005`](specs/0005-l1-multicapsule-coding-evaluation.md) reuses every Spec 0004 execution and grading contract over three content-bound source workspaces with expected derived counts 1, 3, and 5. Two validation capsules cover one-line and three-line LF inputs; a post-candidate holdout capsule covers a five-line CRLF input. Every source omits a trailing newline.

The suite retains two alternating repetitions for every capsule: 12 total runs and six runs per arm. The comparison manifest binds all capsule/workspace identities and both splits. `EvaluationTaskView` still exposes only capsule id, prompt, model identity, and deny-network policy; split labels, grader references, expected values, reports, and prior outcomes remain in the protected control plane.

The committed [G5 machine report](../fixtures/reports/l1-coding-multicapsule-report.json) and [derived summary](../fixtures/reports/l1-coding-multicapsule-summary.txt) record six task successes per arm, baseline/candidate `modelVisibleToolCalls` means of 3/2, and equal `primitiveDispatches` means of 3. Integrity is `valid` and the unchanged curator decision is `eligible`.

The allowed statement is limited to those exact artifacts: the fixed candidate and deterministic actor passed the protected invariant on all three declared fixtures while reducing one model-visible call per run without reducing primitive work. The holdout was not used to discover or propose the already fixed candidate, but it becomes public with the report. It is not a secret benchmark and does not support a real-model or statistical-generalization claim.
