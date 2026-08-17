import { describe, expect, it } from 'vitest'
import {
  createWorkspaceFixture,
  createWorkspaceInstance,
  materializeWorkspaceFixture,
} from '../src/evaluation/workspace.js'

describe('G3 workspace fixtures', () => {
  it('binds sorted workspace-relative files to a content digest and detaches input', () => {
    const source = [{ path: 'z.txt', content: 'z' }, { path: 'a.txt', content: 'a' }]
    const fixture = createWorkspaceFixture(source)
    source[0]!.content = 'changed'
    expect(fixture.schemaVersion).toBe(1)
    expect(fixture.files.map(file => file.path)).toEqual(['a.txt', 'z.txt'])
    expect(fixture.files[1]!.content).toBe('z')
    expect(() => materializeWorkspaceFixture({ ...fixture, fixtureId: 'sha256:' + '0'.repeat(64) })).toThrow(/fixtureId/)
  })

  it.each([
    [[{ path: '../escape', content: 'x' }]],
    [[{ path: 'a//b', content: 'x' }]],
    [[{ path: '/absolute', content: 'x' }]],
    [[{ path: 'a', content: 'x' }, { path: 'a', content: 'y' }]],
  ])('rejects invalid or duplicate paths', (files: { path: string; content: string }[]) => {
    expect(() => createWorkspaceFixture(files)).toThrow()
  })

  it('creates deterministic, isolated mutable instances', () => {
    const fixture = createWorkspaceFixture([{ path: 'a.txt', content: 'one' }])
    const first = createWorkspaceInstance(fixture, { runKey: 'run', ordinal: 0 })
    const second = createWorkspaceInstance(fixture, { runKey: 'run', ordinal: 1 })
    expect(first.instanceId).not.toBe(second.instanceId)
    expect(first.startingDigest).toBe(fixture.fixtureId)
    first.write('a.txt', 'changed')
    expect(first.read('a.txt')).toBe('changed')
    expect(second.read('a.txt')).toBe('one')
    expect(first.list()).toEqual(['a.txt'])
  })

  it('rejects every access after disposal and exposes cleanup state', () => {
    const workspace = createWorkspaceInstance(createWorkspaceFixture([]), { runKey: 'run', ordinal: 0 })
    workspace.dispose()
    expect(workspace.disposed).toBe(true)
    expect(workspace.cleanupState).toBe('disposed')
    expect(workspace.isDisposed()).toBe(true)
    expect(() => workspace.list()).toThrow(/disposed/)
    expect(() => workspace.read('missing')).toThrow(/disposed/)
    expect(() => workspace.write('new.txt', 'x')).toThrow(/disposed/)
  })
})
