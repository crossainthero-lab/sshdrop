import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir, homedir } from 'node:os'
import { join, sep } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  listConcreteAliases,
  parseSshConfig,
  resolveHostParams,
  SshConfigImportService
} from './index'
import type { DeviceProfile } from '../../../shared/types'

// Real OpenSSH semantics: for each parameter, "the first obtained value
// will be used", scanning top-to-bottom. That means a `Host *` block of
// defaults must come at the END of the file to act as a fallback - if it
// were first, it would win over every more specific block below it. This
// fixture follows that real-world convention (specific hosts first,
// catch-all defaults last) so the expectations below match how ssh/scp
// actually resolve these files.
const SAMPLE_CONFIG = `# personal SSH config
Host macbook
  HostName 192.168.1.20
  User billy
  IdentityFile ~/.ssh/id_ed25519

Host web1 web2
  HostName cluster.example.com
  User deploy

Host wildcard-*
  User ignored

Host !excluded-host excluded-*
  User also-ignored

Host onlyport
  Port 2222

Host *
  User defaultuser
  Port 2200
`

describe('parseSshConfig', () => {
  it('collects leading directives (before any Host line) into an implicit Host * block', () => {
    const blocks = parseSshConfig('User leadinguser\nPort 2201\n\nHost x\n  User y\n')
    expect(blocks[0]).toMatchObject({ type: 'host', patterns: ['*'] })
    expect(blocks[0].params).toContainEqual({ key: 'user', value: 'leadinguser' })
  })

  it('splits multiple space-separated Host patterns on one line', () => {
    const blocks = parseSshConfig(SAMPLE_CONFIG)
    const web = blocks.find((b) => b.patterns.includes('web1'))
    expect(web?.patterns).toEqual(['web1', 'web2'])
  })

  it('ignores comments and blank lines', () => {
    const blocks = parseSshConfig('# comment only\n\n\nHost x\n  User y\n')
    expect(listConcreteAliases(blocks)).toEqual(['x'])
  })
})

describe('listConcreteAliases', () => {
  it('excludes wildcard-only, glob, and negated patterns', () => {
    const blocks = parseSshConfig(SAMPLE_CONFIG)
    const aliases = listConcreteAliases(blocks)
    expect(aliases).toEqual(['macbook', 'web1', 'web2', 'onlyport'])
    expect(aliases).not.toContain('*')
    expect(aliases).not.toContain('wildcard-*')
  })

  it('de-duplicates repeated aliases across blocks', () => {
    const blocks = parseSshConfig('Host dupe\n  User a\n\nHost dupe\n  User b\n')
    expect(listConcreteAliases(blocks)).toEqual(['dupe'])
  })
})

describe('resolveHostParams', () => {
  it('resolves a fully specified host', () => {
    const blocks = parseSshConfig(SAMPLE_CONFIG)
    const resolved = resolveHostParams(blocks, 'macbook')
    expect(resolved.hostName).toBe('192.168.1.20')
    expect(resolved.user).toBe('billy')
    expect(resolved.identityFile).toBe('~/.ssh/id_ed25519')
  })

  it('falls back to the global Host * defaults for unset fields', () => {
    const blocks = parseSshConfig(SAMPLE_CONFIG)
    const resolved = resolveHostParams(blocks, 'onlyport')
    // Host-specific Port (2222) wins over the global default (2200); the
    // global User default fills in since "onlyport" sets none of its own.
    expect(resolved.port).toBe(2222)
    expect(resolved.user).toBe('defaultuser')
  })

  it('applies the specific value before the later global default (first value wins)', () => {
    const blocks = parseSshConfig(SAMPLE_CONFIG)
    const resolved = resolveHostParams(blocks, 'macbook')
    // "macbook"'s own User (billy) must win over the global default (defaultuser).
    expect(resolved.user).toBe('billy')
  })

  it('honours negated patterns by excluding the block entirely', () => {
    const blocks = parseSshConfig(SAMPLE_CONFIG)
    // "excluded-host" matches the negated pattern "!excluded-host" inside a
    // block that would otherwise match via "excluded-*", so that whole
    // block must not apply.
    const resolved = resolveHostParams(blocks, 'excluded-host')
    expect(resolved.user).not.toBe('also-ignored')
  })
})

describe('SshConfigImportService', () => {
  let dir: string
  let configPath: string

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sshdrop-sshconfig-'))
    configPath = join(dir, 'config')
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('returns no candidates when the config file does not exist', async () => {
    const service = new SshConfigImportService(join(dir, 'missing-config'))
    expect(await service.listCandidates([])).toEqual([])
  })

  it('lists candidates with resolved fields and default port 22', async () => {
    await writeFile(configPath, 'Host lab\n  HostName 192.0.2.5\n  User will\n  Port 2200\n')
    const service = new SshConfigImportService(configPath)
    const candidates = await service.listCandidates([])
    expect(candidates).toEqual([
      {
        hostAlias: 'lab',
        host: '192.0.2.5',
        port: 2200,
        username: 'will',
        identityFile: undefined,
        alreadyImported: false
      }
    ])
  })

  it('defaults to port 22 when Port is not specified', async () => {
    await writeFile(configPath, 'Host bare\n  HostName 10.0.0.1\n  User me\n')
    const service = new SshConfigImportService(configPath)
    const [candidate] = await service.listCandidates([])
    expect(candidate.port).toBe(22)
  })

  it('flags a candidate as alreadyImported when a matching saved device exists', async () => {
    await writeFile(configPath, 'Host lab\n  HostName 192.0.2.5\n  User will\n  Port 22\n')
    const service = new SshConfigImportService(configPath)
    const existing: DeviceProfile[] = [
      {
        id: 'abc',
        name: 'Lab box',
        host: '192.0.2.5',
        port: 22,
        username: 'will',
        auth: { method: 'agent' },
        source: 'saved',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    ]
    const [candidate] = await service.listCandidates(existing)
    expect(candidate.alreadyImported).toBe(true)
  })

  it('builds a privateKey DeviceInput when IdentityFile is set, and expands ~', async () => {
    await writeFile(
      configPath,
      'Host lab\n  HostName 192.0.2.5\n  User will\n  IdentityFile ~/.ssh/id_ed25519\n'
    )
    const service = new SshConfigImportService(configPath)
    const input = await service.getDeviceInput('lab')
    expect(input.auth.method).toBe('privateKey')
    expect(input.auth.identityFile).not.toContain('~')
    expect(input.auth.identityFile).toBe(join(homedir(), '.ssh', 'id_ed25519'))
    expect(input.auth.identityFile?.startsWith(homedir() + sep)).toBe(true)
  })

  it('builds an agent DeviceInput when no IdentityFile is set', async () => {
    await writeFile(configPath, 'Host lab\n  HostName 192.0.2.5\n  User will\n')
    const service = new SshConfigImportService(configPath)
    const input = await service.getDeviceInput('lab')
    expect(input.auth).toEqual({ method: 'agent' })
  })

  it('throws for an alias that is not a concrete host in the file', async () => {
    await writeFile(configPath, 'Host lab\n  HostName 192.0.2.5\n  User will\n')
    const service = new SshConfigImportService(configPath)
    await expect(service.getDeviceInput('does-not-exist')).rejects.toThrow()
  })

  it('never modifies the original SSH config file on disk', async () => {
    const original = 'Host lab\n  HostName 192.0.2.5\n  User will\n  Port 2200\n'
    await writeFile(configPath, original)
    const service = new SshConfigImportService(configPath)

    await service.listCandidates([])
    await service.getDeviceInput('lab')

    const afterContent = await readFile(configPath, 'utf-8')
    expect(afterContent).toBe(original)
  })

  it('treats a directory containing only an unrelated file as "no config"', async () => {
    const emptyDir = join(dir, 'empty')
    await mkdir(emptyDir, { recursive: true })
    const service = new SshConfigImportService(join(emptyDir, 'config'))
    expect(await service.listCandidates([])).toEqual([])
  })
})
