import { jsonDigest, materializeJson } from '../core/json.js'

export type Digest = `sha256:${string}`

export interface WorkspaceFixtureFile {
  readonly path: string
  readonly content: string
}

export interface WorkspaceFixtureArtifact {
  readonly schemaVersion: 1
  readonly fixtureId: Digest
  readonly files: readonly WorkspaceFixtureFile[]
}

export type WorkspaceCleanupState = 'active' | 'disposed'

export interface WorkspaceInstance {
  readonly instanceId: Digest
  readonly fixtureId: Digest
  readonly startingDigest: Digest
  readonly cleanupState: WorkspaceCleanupState
  readonly disposed: boolean
  read(path: string): string
  write(path: string, content: string): void
  list(): readonly string[]
  dispose(): void
  isDisposed(): boolean
}

const DIGEST = /^sha256:[0-9a-f]{64}$/u

function assertPath(path: unknown): asserts path is string {
  if (typeof path !== 'string' || path.length === 0 || path.includes('\0') || path.includes('\\')) {
    throw new TypeError('workspace path must be a non-empty normalized relative string')
  }
  if (path.startsWith('/') || /^[A-Za-z]:/u.test(path) || path.split('/').some(segment => segment === '' || segment === '.' || segment === '..')) {
    throw new TypeError('workspace path must be normalized and workspace-relative')
  }
}

function assertDigest(value: unknown, name: string): asserts value is Digest {
  if (typeof value !== 'string' || !DIGEST.test(value)) throw new TypeError(`${name} must be a sha256 digest`)
}

function normalizeFiles(files: unknown): WorkspaceFixtureFile[] {
  if (!Array.isArray(files)) throw new TypeError('fixture files must be an array')
  const normalized: WorkspaceFixtureFile[] = []
  const seen = new Set<string>()
  for (const file of files) {
    if (typeof file !== 'object' || file === null || Array.isArray(file)) throw new TypeError('fixture file must be an object')
    const record = file as Record<string, unknown>
    if (Object.keys(record).length !== 2 || !('path' in record) || !('content' in record)) throw new TypeError('fixture file has unknown or missing fields')
    assertPath(record.path)
    if (typeof record.content !== 'string') throw new TypeError('fixture content must be a string')
    if (seen.has(record.path)) throw new TypeError(`duplicate fixture path: ${record.path}`)
    seen.add(record.path)
    normalized.push({ path: record.path, content: record.content })
  }
  normalized.sort((a, b) => a.path.localeCompare(b.path))
  return normalized
}

/** Validate, normalize, detach, and freeze a maintainer-authored fixture artifact. */
export function materializeWorkspaceFixture(input: unknown): WorkspaceFixtureArtifact {
  const detached = materializeJson(input).value as unknown
  if (typeof detached !== 'object' || detached === null || Array.isArray(detached)) throw new TypeError('fixture must be an object')
  const record = detached as Record<string, unknown>
  if (Object.keys(record).length !== 3 || record.schemaVersion !== 1 || !('fixtureId' in record) || !('files' in record)) {
    throw new TypeError('fixture schemaVersion must be 1 with fixtureId and files')
  }
  assertDigest(record.fixtureId, 'fixtureId')
  const files = normalizeFiles(record.files)
  const expected = jsonDigest({ schemaVersion: 1, files }) as Digest
  if (record.fixtureId !== expected) throw new TypeError('fixtureId does not match fixture contents')
  return materializeJson({ schemaVersion: 1, fixtureId: expected, files }).value as unknown as WorkspaceFixtureArtifact
}

/** Build a content-bound fixture from file declarations. */
export function createWorkspaceFixture(files: readonly WorkspaceFixtureFile[]): WorkspaceFixtureArtifact {
  const detached = materializeJson(files).value
  const normalized = normalizeFiles(detached)
  const fixtureId = jsonDigest({ schemaVersion: 1, files: normalized }) as Digest
  return materializeWorkspaceFixture({ schemaVersion: 1, fixtureId, files: normalized })
}

function ensureLive(state: WorkspaceCleanupState): void {
  if (state === 'disposed') throw new Error('workspace has been disposed')
}

export function createWorkspaceInstance(
  fixtureInput: WorkspaceFixtureArtifact,
  options: { readonly runKey?: string; readonly ordinal?: number } = {},
): WorkspaceInstance {
  const fixture = materializeWorkspaceFixture(fixtureInput)
  const runKey = options.runKey ?? 'default'
  const ordinal = options.ordinal ?? 0
  if (typeof runKey !== 'string' || !Number.isSafeInteger(ordinal) || ordinal < 0) throw new TypeError('invalid workspace instance key')
  const instanceId = jsonDigest({ fixtureId: fixture.fixtureId, runKey, ordinal }) as Digest
  const files = new Map(fixture.files.map(file => [file.path, file.content]))
  let state: WorkspaceCleanupState = 'active'
  const workspace: WorkspaceInstance = {
    instanceId,
    fixtureId: fixture.fixtureId,
    startingDigest: fixture.fixtureId,
    get cleanupState() { return state },
    get disposed() { return state === 'disposed' },
    read(path) { ensureLive(state); assertPath(path); const content = files.get(path); if (content === undefined) throw new Error(`workspace file not found: ${path}`); return content },
    write(path, content) { ensureLive(state); assertPath(path); if (typeof content !== 'string') throw new TypeError('workspace content must be a string'); files.set(path, content) },
    list() { ensureLive(state); return Object.freeze([...files.keys()].sort()) },
    dispose() { state = 'disposed'; files.clear() },
    isDisposed() { return state === 'disposed' },
  }
  return Object.freeze(workspace)
}

export const createWorkspace = createWorkspaceInstance
