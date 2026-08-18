import { createHash } from 'node:crypto'
import { posix } from 'node:path'

export const G4_SOURCE_VERSION = '0.1.0'
export const G4_PACKAGE_MANAGER = 'pnpm@11.19.0'
export const G4_NODE_ENGINES = '^22.19.0 || ^24.0.0'

export const REQUIRED_PUBLIC_FILES = Object.freeze([
  '.github/workflows/ci.yml',
  '.node-version',
  'AGENTS.md',
  'CHANGELOG.md',
  'CODE_OF_CONDUCT.md',
  'CONTRIBUTING.md',
  'LICENSE',
  'README.md',
  'README.zh-CN.md',
  'SECURITY.md',
  'docs/README.md',
  'docs/getting-started.md',
  'docs/limitations.md',
  'docs/specs/0003-g4-public-reference-mvp.md',
  'docs/specs/0004-l1-coding-capsule-closure.md',
  'docs/specs/0005-l1-multicapsule-coding-evaluation.md',
  'docs/upstream.md',
  'fixtures/reports/g3-reference-report.json',
  'fixtures/reports/g3-reference-summary.txt',
  'fixtures/reports/l1-coding-reference-report.json',
  'fixtures/reports/l1-coding-reference-summary.txt',
  'fixtures/reports/l1-coding-multicapsule-report.json',
  'fixtures/reports/l1-coding-multicapsule-summary.txt',
  'package.json',
  'pnpm-lock.yaml',
] as const)

export interface ReleaseIssue {
  readonly code: string
  readonly path: string
  readonly message: string
}

export interface ReleasePackageJson {
  readonly name?: unknown
  readonly version?: unknown
  readonly private?: unknown
  readonly license?: unknown
  readonly packageManager?: unknown
  readonly engines?: unknown
  readonly scripts?: unknown
  readonly dependencies?: unknown
}

function issue(code: string, path: string, message: string): ReleaseIssue {
  return Object.freeze({ code, path, message })
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

export function inspectRequiredPublicFiles(paths: ReadonlySet<string>): readonly ReleaseIssue[] {
  return Object.freeze(REQUIRED_PUBLIC_FILES
    .filter(path => !paths.has(path))
    .map(path => issue('missing-file', path, 'required public release file is missing')))
}

const PINNED_RUNTIME_DEPENDENCIES: Readonly<Record<string, string>> = Object.freeze({
  '@deepseek-ai/cordis': '4.0.1',
  '@deepseek-ai/dsh-agent': '0.1.0-rc.6',
  '@deepseek-ai/dsh-llm': '0.1.0-rc.6',
  '@deepseek-ai/dsh-session': '0.1.0-rc.6',
  '@deepseek-ai/dsh-session-query': '0.1.0-rc.6',
  '@deepseek-ai/dsh-system-prompt': '0.1.0-rc.6',
  '@deepseek-ai/dsh-tools': '0.1.0-rc.6',
})

export function inspectPackageMetadata(value: ReleasePackageJson): readonly ReleaseIssue[] {
  const issues: ReleaseIssue[] = []
  const path = 'package.json'
  if (value.name !== '@evodsh/core') issues.push(issue('package-metadata', path, 'package name must be @evodsh/core'))
  if (value.version !== G4_SOURCE_VERSION) issues.push(issue('package-metadata', path, `source version must be ${G4_SOURCE_VERSION}`))
  if (value.private !== true) issues.push(issue('package-metadata', path, 'package must remain private in G4'))
  if (value.license !== 'MIT') issues.push(issue('package-metadata', path, 'license must use the SPDX MIT identifier'))
  if (value.packageManager !== G4_PACKAGE_MANAGER) {
    issues.push(issue('package-metadata', path, `packageManager must be ${G4_PACKAGE_MANAGER}`))
  }
  const engines = record(value.engines)
  if (engines?.node !== G4_NODE_ENGINES) {
    issues.push(issue('package-metadata', path, `Node.js engines must be ${G4_NODE_ENGINES}`))
  }
  const scripts = record(value.scripts)
  for (const name of [
    'demo',
    'generate:g3-reference',
    'generate:coding-reference',
    'generate:coding-multicapsule',
    'release:check',
  ]) {
    if (typeof scripts?.[name] !== 'string') issues.push(issue('package-metadata', path, `script ${name} is required`))
  }
  const dependencies = record(value.dependencies)
  for (const [name, version] of Object.entries(PINNED_RUNTIME_DEPENDENCIES)) {
    if (dependencies?.[name] !== version) {
      issues.push(issue('dsh-metadata', path, `${name} must be pinned to ${version}`))
    }
  }
  return Object.freeze(issues)
}

export function inspectPublicTextContracts(input: {
  readonly license: string
  readonly nodeVersion: string
  readonly ciWorkflow: string
}): readonly ReleaseIssue[] {
  const issues: ReleaseIssue[] = []
  const licenseMarkers = [
    'MIT License',
    'Copyright (c) 2026 EvoDSH contributors',
    'Permission is hereby granted, free of charge',
    'THE SOFTWARE IS PROVIDED "AS IS"',
  ]
  if (licenseMarkers.some(marker => !input.license.includes(marker))) {
    issues.push(issue('license', 'LICENSE', 'license text does not match the accepted MIT release contract'))
  }
  if (input.nodeVersion.trim() !== '24.19.0') {
    issues.push(issue('runtime-pin', '.node-version', 'preferred Node.js version must be 24.19.0'))
  }
  const workflowMarkers = [
    'node: [22.19.0, 24.19.0]',
    'version: 11.19.0',
    'pnpm install --frozen-lockfile',
    'pnpm release:check',
    'contents: read',
  ]
  if (workflowMarkers.some(marker => !input.ciWorkflow.includes(marker))) {
    issues.push(issue('ci-contract', '.github/workflows/ci.yml', 'CI does not cover the declared runtime and release-check contract'))
  }
  return Object.freeze(issues)
}

const SENSITIVE_PATTERNS: readonly { readonly label: string; readonly pattern: RegExp }[] = Object.freeze([
  { label: 'macOS user-home path', pattern: /\/Users\/[A-Za-z0-9._-]+\//u },
  { label: 'Linux user-home path', pattern: /\/home\/[A-Za-z0-9._-]+\//u },
  { label: 'Windows user-home path', pattern: /[A-Za-z]:\\Users\\[A-Za-z0-9._-]+\\/u },
  { label: 'private-key material', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/u },
  { label: 'AWS access-key shape', pattern: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/u },
  { label: 'GitHub token shape', pattern: /\b(?:github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{20,})\b/u },
  { label: 'provider API-key shape', pattern: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/u },
])

export function inspectSensitiveText(path: string, content: string): readonly ReleaseIssue[] {
  return Object.freeze(SENSITIVE_PATTERNS
    .filter(({ pattern }) => pattern.test(content))
    .map(({ label }) => issue('sensitive-content', path, `${label} is not allowed in public evidence or documentation`)))
}

function slugHeading(value: string): string {
  return value
    .trim()
    .toLocaleLowerCase('en-US')
    .replace(/[`*_~]/gu, '')
    .replace(/[^\p{Letter}\p{Number}\s-]/gu, '')
    .replace(/\s+/gu, '-')
    .replace(/-+/gu, '-')
}

function markdownAnchors(content: string): ReadonlySet<string> {
  const anchors = new Set<string>()
  const counts = new Map<string, number>()
  let fenced = false
  for (const line of content.split(/\r?\n/u)) {
    if (/^\s*```/u.test(line)) {
      fenced = !fenced
      continue
    }
    if (fenced) continue
    const match = /^(?:\s{0,3})#{1,6}\s+(.+?)\s*#*\s*$/u.exec(line)
    if (match?.[1] === undefined) continue
    const base = slugHeading(match[1])
    const count = counts.get(base) ?? 0
    counts.set(base, count + 1)
    anchors.add(count === 0 ? base : `${base}-${count}`)
  }
  return anchors
}

function parseLocalTarget(rawTarget: string): { readonly file: string; readonly anchor: string } | undefined {
  let target = rawTarget.trim()
  if (target.startsWith('<') && target.endsWith('>')) target = target.slice(1, -1)
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/iu.test(target)) return undefined
  const hashIndex = target.indexOf('#')
  const encodedFile = hashIndex === -1 ? target : target.slice(0, hashIndex)
  const encodedAnchor = hashIndex === -1 ? '' : target.slice(hashIndex + 1)
  try {
    return Object.freeze({ file: decodeURIComponent(encodedFile), anchor: decodeURIComponent(encodedAnchor) })
  } catch {
    return Object.freeze({ file: '\0invalid-encoding', anchor: '' })
  }
}

export function inspectMarkdownLinks(
  documents: ReadonlyMap<string, string>,
  existingPaths: ReadonlySet<string>,
): readonly ReleaseIssue[] {
  const issues: ReleaseIssue[] = []
  for (const [sourcePath, content] of documents) {
    for (const match of content.matchAll(/\[[^\]]*\]\(([^)]+)\)/gu)) {
      const rawTarget = match[1]
      if (rawTarget === undefined) continue
      const target = parseLocalTarget(rawTarget)
      if (target === undefined) continue
      const targetPath = target.file.length === 0
        ? sourcePath
        : posix.normalize(posix.join(posix.dirname(sourcePath), target.file))
      if (targetPath.startsWith('../') || targetPath === '..' || !existingPaths.has(targetPath)) {
        issues.push(issue('markdown-link', sourcePath, `local link does not resolve: ${rawTarget}`))
        continue
      }
      if (target.anchor.length > 0) {
        const targetContent = documents.get(targetPath)
        if (targetContent === undefined || !markdownAnchors(targetContent).has(target.anchor.toLocaleLowerCase('en-US'))) {
          issues.push(issue('markdown-link', sourcePath, `local anchor does not resolve: ${rawTarget}`))
        }
      }
    }
  }
  return Object.freeze(issues)
}

export function sha256Digest(content: string | Uint8Array): string {
  return `sha256:${createHash('sha256').update(content).digest('hex')}`
}

export function inspectCompatibilityMetadata(input: {
  readonly actualLockDigest: string
  readonly expectedLockDigest: string
  readonly upstreamDocument: string
  readonly identitySource: string
}): readonly ReleaseIssue[] {
  const issues: ReleaseIssue[] = []
  if (input.actualLockDigest !== input.expectedLockDigest) {
    issues.push(issue('dsh-lock', 'pnpm-lock.yaml', 'lockfile digest differs from the supported DSH identity'))
  }
  if (!input.identitySource.includes(`'${input.expectedLockDigest}'`)) {
    issues.push(issue('dsh-lock', 'src/dsh/identity.ts', 'identity source does not record the expected lockfile digest'))
  }
  if (!input.upstreamDocument.includes(input.expectedLockDigest)
    || !input.upstreamDocument.includes('`0.1.0-rc.6`')) {
    issues.push(issue('dsh-lock', 'docs/upstream.md', 'upstream documentation does not record the exact supported DSH identity'))
  }
  return Object.freeze(issues)
}
