# Getting started from source

The current source checkout supports a credential-free deterministic reference demo covering G3, the L1 coding closure, and G5 multi-capsule evidence. It is not an npm package, hosted service, or stable library API.

## Prerequisites

- Git.
- Node.js `22.19.0` or later in the Node.js 22 line, or a Node.js 24 release. `.node-version` records the preferred verified release.
- pnpm `11.19.0` exactly. `package.json` records the package-manager identity.
- A macOS or Linux environment. Windows is not currently verified.

The separate DeepSeek Harness source checkout, a model-provider account, API keys, Docker, and global EvoDSH installation are not required.

## Install

Clone the repository through its host, enter the checkout, activate a supported Node.js runtime, and run:

```bash
pnpm install --frozen-lockfile
```

If pnpm is not already available, install pnpm `11.19.0` using pnpm's supported installation method before following this project setup. Package-manager installation is an environment prerequisite, not an EvoDSH installation side effect. Do not substitute another package manager when producing compatibility evidence.

The install step may access the package registry. It installs dependencies only inside the source checkout and pnpm's shared content-addressed store.

## Run the reference demo

```bash
pnpm demo
```

The command compiles into ignored `dist/` output, reconstructs the accepted L1 candidate, runs the G3 value-returning fixture, single-capsule coding fixture, and three-capsule G5 matrix, validates all three machine-report/summary pairs, and prints their stable identities and decisions. It exits non-zero if any artifact is malformed or stale.

After dependencies are installed, the demo requires no model credentials or network access. Each `eligible` result is limited to its named deterministic fixture policy. See [Limitations](limitations.md) before interpreting it.

## Verify the release controls

```bash
pnpm release:check
```

This runs type checking, all behavioral tests, the read-only demo, artifact freshness, public-file and Markdown-link validation, pinned DSH metadata checks, and a narrow sensitive-content scan.

Maintainers may intentionally regenerate the committed evidence with:

```bash
pnpm generate:g3-reference
pnpm generate:coding-reference
pnpm generate:coding-multicapsule
pnpm release:check
```

Generation writes tracked files and therefore requires review. The ordinary demo does not.

## Troubleshooting

- If the engine check fails, activate a Node.js 22 or 24 release allowed by `package.json`; do not treat another release line as compatibility evidence.
- If pnpm reports a lockfile mismatch, do not use `--no-frozen-lockfile`. Restore the reviewed lockfile or review and commit an intentional dependency change under the spec-first workflow.
- If the demo reports stale evidence, run only the generation command for the intentionally changed suite, then review the report diff.
- If dependency installation cannot reach the registry, configure the package manager for the environment or use an already populated pnpm store. The demo itself does not contact a provider.

## Uninstall

EvoDSH creates no global service, provider credential, shell profile entry, or system configuration. Remove the local source checkout using the operating system's file manager or another deliberate, path-verified method. The ignored `dist/` and `node_modules/` directories are contained in that checkout.

pnpm's shared store is not EvoDSH-specific. Removing or pruning it is optional package-manager maintenance and may affect other projects, so it is not part of EvoDSH uninstallation.
