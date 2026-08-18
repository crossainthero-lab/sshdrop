import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CredentialStore, type SafeStorageLike } from './index'

/** Shifts each char code so the on-disk bytes never contain the plaintext. */
function shift(text: string, by: number): string {
  return Array.from(text)
    .map((char) => String.fromCharCode(char.charCodeAt(0) + by))
    .join('')
}

/**
 * Reversible, non-identity "encryption" that stands in for Electron's real
 * `safeStorage` (OS keychain/DPAPI/libsecret) so this suite can run outside
 * a running Electron app, while still exercising the real code path and
 * genuinely not leaving the plaintext bytes on disk.
 */
function createFakeSafeStorage(available = true): SafeStorageLike {
  return {
    isEncryptionAvailable: () => available,
    encryptString: (plainText: string) => Buffer.from(shift(plainText, 3), 'utf-8'),
    decryptString: (encrypted: Buffer) => shift(encrypted.toString('utf-8'), -3)
  }
}

describe('CredentialStore', () => {
  let dir: string

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sshdrop-secrets-'))
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('returns undefined for a device with no saved secret', async () => {
    const store = new CredentialStore(dir, createFakeSafeStorage())
    expect(await store.getSecret('device-1')).toBeUndefined()
    expect(await store.hasSecret('device-1')).toBe(false)
  })

  it('round-trips a secret through the OS-backed encryption', async () => {
    const store = new CredentialStore(dir, createFakeSafeStorage())
    await store.setSecret('device-1', 'super-secret-passphrase')
    expect(await store.getSecret('device-1')).toBe('super-secret-passphrase')
    expect(await store.hasSecret('device-1')).toBe(true)
  })

  it('never writes the plaintext secret to disk', async () => {
    const store = new CredentialStore(dir, createFakeSafeStorage())
    await store.setSecret('device-1', 'super-secret-passphrase')
    const raw = await readFile(join(dir, 'device-1.secret'), 'utf-8')
    expect(raw).not.toContain('super-secret-passphrase')
  })

  it('refuses to store a secret in plaintext when encryption is unavailable', async () => {
    const store = new CredentialStore(dir, createFakeSafeStorage(false))
    await expect(store.setSecret('device-1', 'whatever')).rejects.toThrow(
      /secure storage is unavailable/i
    )
    expect(await store.hasSecret('device-1')).toBe(false)
  })

  it('deleteSecret removes a stored secret and is a no-op when nothing was stored', async () => {
    const store = new CredentialStore(dir, createFakeSafeStorage())
    await store.setSecret('device-1', 'secret')
    await store.deleteSecret('device-1')
    expect(await store.hasSecret('device-1')).toBe(false)

    // Deleting again (or a device that never had a secret) must not throw.
    await expect(store.deleteSecret('device-1')).resolves.toBeUndefined()
    await expect(store.deleteSecret('never-had-one')).resolves.toBeUndefined()
  })

  it('keeps secrets for different devices isolated from each other', async () => {
    const store = new CredentialStore(dir, createFakeSafeStorage())
    await store.setSecret('device-1', 'secret-one')
    await store.setSecret('device-2', 'secret-two')
    expect(await store.getSecret('device-1')).toBe('secret-one')
    expect(await store.getSecret('device-2')).toBe('secret-two')
  })
})
