import { readFile } from 'node:fs/promises'
import { homedir, userInfo } from 'node:os'
import { join } from 'node:path'
import type { DeviceInput, DeviceProfile, SshConfigImportCandidate } from '../../../shared/types'

/**
 * Reads (never writes) the user's `~/.ssh/config` and offers its `Host`
 * entries as importable SSHDrop devices. Mirrors the behaviour of the
 * legacy Go CLI's `internal/devices/sshconfig.go`, reimplemented here
 * without a third-party ssh_config dependency.
 *
 * This module never opens the file for writing and never mutates its
 * contents - `readBlocks()` is the only place the file is touched, and it
 * only calls `fs.readFile`.
 */

export interface ParsedConfigBlock {
  type: 'host' | 'match'
  /** Raw Host patterns for this block (e.g. ["web1", "web2"], ["*"]). Empty for `match` blocks. */
  patterns: string[]
  /** Key/value pairs declared inside this block, in file order. Keys are lowercased. */
  params: Array<{ key: string; value: string }>
}

export function defaultSshConfigPath(): string {
  return join(homedir(), '.ssh', 'config')
}

/** Strips a single pair of surrounding double quotes, e.g. `"C:\my key"` -> `C:\my key`. */
function stripQuotes(value: string): string {
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1)
  }
  return value
}

/**
 * Parses ssh_config syntax into an ordered list of Host/Match blocks. Any
 * directives appearing before the first `Host`/`Match` line are collected
 * into an implicit leading `Host *` block, matching real ssh_config
 * semantics where such directives apply globally.
 */
export function parseSshConfig(content: string): ParsedConfigBlock[] {
  const blocks: ParsedConfigBlock[] = []
  let current: ParsedConfigBlock = { type: 'host', patterns: ['*'], params: [] }
  blocks.push(current)

  for (const rawLine of content.split(/\r\n|\r|\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue

    // Directives are `Key value`, `Key=value`, or `Key "quoted value"`.
    const match = /^([A-Za-z][\w-]*)\s*=?\s*(.*)$/.exec(line)
    if (!match) continue
    const key = match[1].toLowerCase()
    const value = stripQuotes(match[2].trim())

    if (key === 'host') {
      current = { type: 'host', patterns: value.split(/\s+/).filter(Boolean), params: [] }
      blocks.push(current)
    } else if (key === 'match') {
      // Match blocks depend on runtime conditions (exec/canonical/etc.) that
      // cannot be safely evaluated during a static import, so their
      // directives are deliberately never applied to any host alias.
      current = { type: 'match', patterns: [], params: [] }
      blocks.push(current)
    } else {
      current.params.push({ key, value })
    }
  }

  return blocks
}

/** Converts an ssh_config glob pattern (`*`, `?`) into a RegExp. */
function wildcardToRegExp(pattern: string): RegExp {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.')
  return new RegExp(`^${escaped}$`)
}

/**
 * Whether a Host line's pattern list matches a given alias, honouring `!`
 * negation the way OpenSSH does: a negated pattern match excludes the
 * block outright, regardless of other positive matches.
 */
function matchesHostBlock(patterns: string[], alias: string): boolean {
  let matched = false
  for (const raw of patterns) {
    const negated = raw.startsWith('!')
    const pattern = negated ? raw.slice(1) : raw
    if (wildcardToRegExp(pattern).test(alias)) {
      if (negated) return false
      matched = true
    }
  }
  return matched
}

/**
 * Host aliases that are concrete, importable device names - i.e. not `*`
 * and not a glob/negation pattern. Order-preserving, de-duplicated.
 */
export function listConcreteAliases(blocks: ParsedConfigBlock[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const block of blocks) {
    if (block.type !== 'host') continue
    for (const pattern of block.patterns) {
      if (pattern === '*' || /[*?!]/.test(pattern)) continue
      if (seen.has(pattern)) continue
      seen.add(pattern)
      result.push(pattern)
    }
  }
  return result
}

export interface ResolvedHostParams {
  hostName?: string
  port?: number
  user?: string
  identityFile?: string
}

/**
 * Resolves the effective HostName/Port/User/IdentityFile for a concrete
 * alias by scanning every matching block in file order and keeping the
 * first value seen per key - the same "first obtained value wins" rule
 * OpenSSH uses, which is also what makes trailing `Host *` blocks act as
 * defaults instead of overrides.
 */
export function resolveHostParams(blocks: ParsedConfigBlock[], alias: string): ResolvedHostParams {
  const raw: Record<string, string> = {}
  for (const block of blocks) {
    if (block.type !== 'host') continue
    if (!matchesHostBlock(block.patterns, alias)) continue
    for (const { key, value } of block.params) {
      if (!(key in raw)) raw[key] = value
    }
  }

  const resolved: ResolvedHostParams = {}
  if (raw.hostname) resolved.hostName = raw.hostname
  if (raw.user) resolved.user = raw.user
  if (raw.identityfile) resolved.identityFile = raw.identityfile
  if (raw.port) {
    const port = Number.parseInt(raw.port, 10)
    if (Number.isFinite(port) && port > 0 && port <= 65535) resolved.port = port
  }
  return resolved
}

function expandHome(path: string): string {
  if (!path) return path
  if (path === '~') return homedir()
  if (path.startsWith('~/') || path.startsWith('~\\')) return join(homedir(), path.slice(2))
  return path
}

function currentOsUsername(): string | undefined {
  try {
    return userInfo().username || undefined
  } catch {
    return undefined
  }
}

export class SshConfigImportService {
  private readonly configPath: string

  constructor(configPath: string = defaultSshConfigPath()) {
    this.configPath = configPath
  }

  /**
   * Opens `~/.ssh/config` read-only. Returns an empty block list (not an
   * error) when the file does not exist, since having no SSH config is a
   * normal state, not a failure.
   */
  private async readBlocks(): Promise<ParsedConfigBlock[]> {
    let content: string
    try {
      content = await readFile(this.configPath, 'utf-8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw error
    }
    return parseSshConfig(content)
  }

  private toCandidate(
    blocks: ParsedConfigBlock[],
    alias: string
  ): Omit<SshConfigImportCandidate, 'alreadyImported'> | null {
    const resolved = resolveHostParams(blocks, alias)
    const host = resolved.hostName ?? alias
    const username = resolved.user ?? currentOsUsername()
    if (!host || !username) return null
    return {
      hostAlias: alias,
      host,
      port: resolved.port ?? 22,
      username,
      identityFile: resolved.identityFile ? expandHome(resolved.identityFile) : undefined
    }
  }

  /**
   * Lists every concrete Host entry as an import candidate. `existingDevices`
   * is used only to flag candidates that already match a saved device
   * (by host + username + port); it does not affect what is read from disk.
   */
  async listCandidates(existingDevices: DeviceProfile[]): Promise<SshConfigImportCandidate[]> {
    const blocks = await this.readBlocks()
    const candidates: SshConfigImportCandidate[] = []
    for (const alias of listConcreteAliases(blocks)) {
      const candidate = this.toCandidate(blocks, alias)
      if (!candidate) continue
      const alreadyImported = existingDevices.some(
        (device) =>
          device.host === candidate.host &&
          device.username === candidate.username &&
          device.port === candidate.port
      )
      candidates.push({ ...candidate, alreadyImported })
    }
    return candidates
  }

  /**
   * Builds a `DeviceInput` ready to hand to `DeviceStore.add` for a given
   * Host alias. Prefers a private key (when `IdentityFile` is set) over
   * agent auth; SSH config never contains passwords, so password auth is
   * never selected here.
   */
  async getDeviceInput(hostAlias: string): Promise<DeviceInput> {
    const blocks = await this.readBlocks()
    if (!listConcreteAliases(blocks).includes(hostAlias)) {
      throw new Error(`No SSH config entry named "${hostAlias}" was found`)
    }
    const candidate = this.toCandidate(blocks, hostAlias)
    if (!candidate) {
      throw new Error(`SSH config entry "${hostAlias}" is missing a resolvable host or username`)
    }
    return {
      name: candidate.hostAlias,
      host: candidate.host,
      port: candidate.port,
      username: candidate.username,
      auth: candidate.identityFile
        ? { method: 'privateKey', identityFile: candidate.identityFile }
        : { method: 'agent' }
    }
  }
}
