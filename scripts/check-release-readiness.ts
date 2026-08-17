import { readFile, readdir } from 'node:fs/promises'
import { relative, resolve, sep } from 'node:path'
import { DSH_DEPENDENCY_LOCK_DIGEST } from '../src/dsh/identity.js'
import {
  inspectCompatibilityMetadata,
  inspectMarkdownLinks,
  inspectPackageMetadata,
  inspectPublicTextContracts,
  inspectRequiredPublicFiles,
  inspectSensitiveText,
  sha256Digest,
  type ReleaseIssue,
  type ReleasePackageJson,
} from '../src/release/readiness.js'

const root = process.cwd()
const ignoredDirectories = new Set(['.git', 'coverage', 'dist', 'node_modules'])

async function walk(directory: string): Promise<string[]> {
  const paths: string[] = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && ignoredDirectories.has(entry.name)) continue
    const absolute = resolve(directory, entry.name)
    if (entry.isDirectory()) paths.push(...await walk(absolute))
    else if (entry.isFile()) paths.push(relative(root, absolute).split(sep).join('/'))
  }
  return paths
}

const paths = await walk(root)
const pathSet = new Set(paths)
const markdown = new Map<string, string>()
for (const path of paths.filter(path => path.endsWith('.md'))) {
  markdown.set(path, await readFile(resolve(root, path), 'utf8'))
}

const issues: ReleaseIssue[] = [...inspectRequiredPublicFiles(pathSet)]
let packageJson: ReleasePackageJson = {}
try {
  packageJson = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8')) as ReleasePackageJson
} catch {
  issues.push({ code: 'package-metadata', path: 'package.json', message: 'package metadata is not valid JSON' })
}
issues.push(...inspectPackageMetadata(packageJson))
issues.push(...inspectPublicTextContracts({
  license: await readFile(resolve(root, 'LICENSE'), 'utf8'),
  nodeVersion: await readFile(resolve(root, '.node-version'), 'utf8'),
  ciWorkflow: await readFile(resolve(root, '.github/workflows/ci.yml'), 'utf8'),
}))
issues.push(...inspectMarkdownLinks(markdown, pathSet))

const sensitivePaths = paths.filter(path =>
  path.endsWith('.md')
  || path === 'fixtures/reports/g3-reference-report.json'
  || path === 'fixtures/reports/g3-reference-summary.txt')
for (const path of sensitivePaths) {
  issues.push(...inspectSensitiveText(path, await readFile(resolve(root, path), 'utf8')))
}

const lockBytes = await readFile(resolve(root, 'pnpm-lock.yaml'))
issues.push(...inspectCompatibilityMetadata({
  actualLockDigest: sha256Digest(lockBytes),
  expectedLockDigest: DSH_DEPENDENCY_LOCK_DIGEST,
  upstreamDocument: await readFile(resolve(root, 'docs/upstream.md'), 'utf8'),
  identitySource: await readFile(resolve(root, 'src/dsh/identity.ts'), 'utf8'),
}))

if (issues.length > 0) {
  console.error(`G4 release readiness failed with ${issues.length} issue(s):`)
  for (const item of issues) console.error(`[${item.code}] ${item.path}: ${item.message}`)
  process.exitCode = 1
} else {
  console.log(`G4 release readiness passed: ${paths.length} files, ${markdown.size} Markdown documents, exact DSH lock ${DSH_DEPENDENCY_LOCK_DIGEST}`)
}
