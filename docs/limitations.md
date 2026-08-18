# Limitations and non-claims

This document owns the public limitations of the current source reference project and its deterministic evaluation evidence.

## Evidence boundary

The committed G3 report uses a deterministic fixture actor, one synthetic value-returning line-count task, in-memory workspace state, a protected deterministic grader, and two alternating pairs. It proves that the bounded observer, candidate, DSH ToolRuntime, paired-evaluation, curator, lineage, and rollback control path can be reconstructed under the recorded identities.

The L1 coding reports use the same deterministic candidate and evaluation contracts. The single-capsule report closes the state-changing code path; the G5 report repeats it across three maintainer-authored TypeScript fixtures with 1/3/5 lines, LF/CRLF inputs, and 12 retained runs. All runs pass the protected invariant, while the candidate uses two rather than three model-visible calls and both arms dispatch three primitives.

None of these reports proves that a real model becomes more capable, reliable, fast, or inexpensive. The coding tasks use no model provider, stochastic actor, real project, command grader, secret holdout set, or statistical sample. The post-candidate holdout becomes public with the report and only qualifies the fixed candidate's construction provenance. This is not a production coding benchmark, leaderboard result, statistically general result, or evidence that the candidate helps tasks outside the named fixture suites.

## Safety and isolation boundary

The v0 candidate language permits only finite static composition of cataloged primitives. It excludes arbitrary generated code, loops, recursion, dynamic tool names, model calls, and permission changes.

Fresh in-memory workspaces prove logical starting-state separation for the fixtures. The trusted exact-replacement helper is not available to candidate composition and can modify only a pre-existing in-memory file after a single literal match. These controls are not a hostile-code sandbox, container boundary, operating-system permission boundary, general patch engine, or production secret-isolation claim. EvoDSH does not currently execute untrusted generated shell code.

## Integration boundary

Only the exact published DeepSeek Harness `0.1.0-rc.6` dependency family and lockfile identity recorded in [upstream integration](upstream.md) are supported. The local rc.5 source checkout is a design reference, not the runtime artifact. Other DSH versions and undocumented internal APIs are unverified.

The supported distribution is a private-marked source package. There is no npm release, stable embedding API, hosted service, binary, container image, or automatic upgrade path.

## Environment and support boundary

Local evidence covers macOS with the recorded Node.js 24 runtime. Repository CI is configured for Linux on Node.js `22.19.0` and `24.19.0`; a configured workflow is not a passing-run claim until the repository host records a run. Windows and other Node.js release lines are unverified.

The current default branch is the only intended fix target until release tags and a version-support policy exist. No response-time, long-term-support, availability, or backward-compatibility guarantee is made.

## Evolution boundary

G4 remains L1 only. EvoDSH does not evolve model weights, context representation, agent-loop policy, approval or sandbox controls, evaluators, graders, curator thresholds, credentials, or promotion authority. Candidate eligibility never implies automatic promotion.
