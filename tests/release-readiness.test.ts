import { describe, expect, it } from 'vitest'
import {
  G4_NODE_ENGINES,
  G4_PACKAGE_MANAGER,
  G4_SOURCE_VERSION,
  inspectCompatibilityMetadata,
  inspectMarkdownLinks,
  inspectPackageMetadata,
  inspectPublicTextContracts,
  inspectSensitiveText,
  sha256Digest,
} from '../src/release/readiness.js'

describe('G4 release readiness controls', () => {
  it('accepts the exact private source-package and DSH metadata contract', () => {
    expect(inspectPackageMetadata({
      name: '@evodsh/core',
      version: G4_SOURCE_VERSION,
      private: true,
      license: 'MIT',
      packageManager: G4_PACKAGE_MANAGER,
      engines: { node: G4_NODE_ENGINES },
      scripts: {
        demo: 'demo',
        'generate:coding-reference': 'generate',
        'generate:coding-multicapsule': 'generate',
        'generate:g3-reference': 'generate',
        'release:check': 'check',
      },
      dependencies: {
        '@deepseek-ai/cordis': '4.0.1',
        '@deepseek-ai/dsh-agent': '0.1.0-rc.6',
        '@deepseek-ai/dsh-llm': '0.1.0-rc.6',
        '@deepseek-ai/dsh-session': '0.1.0-rc.6',
        '@deepseek-ai/dsh-session-query': '0.1.0-rc.6',
        '@deepseek-ai/dsh-system-prompt': '0.1.0-rc.6',
        '@deepseek-ai/dsh-tools': '0.1.0-rc.6',
      },
    })).toEqual([])
    const digest = sha256Digest('lock')
    expect(inspectCompatibilityMetadata({
      actualLockDigest: digest,
      expectedLockDigest: digest,
      upstreamDocument: `runtime \`0.1.0-rc.6\` lock ${digest}`,
      identitySource: `export const lock = '${digest}'`,
    })).toEqual([])
    expect(inspectPublicTextContracts({
      license: 'MIT License\nCopyright (c) 2026 EvoDSH contributors\nPermission is hereby granted, free of charge\nTHE SOFTWARE IS PROVIDED "AS IS"',
      nodeVersion: '24.19.0\n',
      ciWorkflow: 'contents: read\nnode: [22.19.0, 24.19.0]\nversion: 11.19.0\npnpm install --frozen-lockfile\npnpm release:check',
    })).toEqual([])
  })

  it('rejects user-specific absolute paths without echoing the path value', () => {
    const findings = inspectSensitiveText('docs/example.md', 'workspace: /Users/example/secret-project/input.txt')
    expect(findings).toHaveLength(1)
    expect(findings[0]).toMatchObject({ code: 'sensitive-content', path: 'docs/example.md' })
    expect(findings[0]?.message).not.toContain('secret-project')
  })

  it('rejects credential-shaped public content without echoing the value', () => {
    const token = `github_pat_${'A'.repeat(40)}`
    const findings = inspectSensitiveText('fixtures/reports/example.json', `{"token":"${token}"}`)
    expect(findings).toHaveLength(1)
    expect(findings[0]?.message).toContain('GitHub token shape')
    expect(findings[0]?.message).not.toContain(token)
  })

  it('rejects missing Markdown targets and anchors', () => {
    const documents = new Map([
      ['README.md', '[missing](docs/missing.md) [anchor](docs/guide.md#absent)'],
      ['docs/guide.md', '# Present'],
    ])
    const paths = new Set(documents.keys())
    expect(inspectMarkdownLinks(documents, paths).map(item => item.message)).toEqual([
      'local link does not resolve: docs/missing.md',
      'local anchor does not resolve: docs/guide.md#absent',
    ])
  })
})
