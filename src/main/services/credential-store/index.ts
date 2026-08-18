import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/**
 * Minimal contract this service needs from Electron's `safeStorage`, kept
 * as an interface so it can be unit tested without a running Electron app.
 */
export interface SafeStorageLike {
  isEncryptionAvailable(): boolean
  encryptString(plainText: string): Buffer
  decryptString(encrypted: Buffer): string
}

/**
 * Secrets (private key passphrases, passwords used where SSH keys/agent are
 * unavailable) are encrypted at rest using the OS keychain/DPAPI/libsecret
 * via Electron's `safeStorage`, and stored one-file-per-device in the app's
 * userData directory. Plaintext secrets are never written to disk and are
 * never sent back to the renderer.
 *
 * NEVER persist a plaintext password. If `safeStorage` encryption is
 * unavailable on this OS, `setSecret` throws instead of silently falling
 * back to plaintext.
 */
export class CredentialStore {
  private readonly secretsDir: string
  private readonly safeStorage: SafeStorageLike

  constructor(secretsDir: string, safeStorage: SafeStorageLike) {
    this.secretsDir = secretsDir
    this.safeStorage = safeStorage
  }

  private pathFor(deviceId: string): string {
    // deviceId is always a server-generated UUID (see device-store), never
    // renderer-supplied free text, so it is safe to use directly in a path.
    return join(this.secretsDir, `${deviceId}.secret`)
  }

  async setSecret(deviceId: string, secret: string): Promise<void> {
    if (!this.safeStorage.isEncryptionAvailable()) {
      throw new Error(
        'OS-backed secure storage is unavailable on this system; refusing to store a secret in plaintext.'
      )
    }
    await mkdir(this.secretsDir, { recursive: true })
    const encrypted = this.safeStorage.encryptString(secret)
    await writeFile(this.pathFor(deviceId), encrypted, { mode: 0o600 })
  }

  async getSecret(deviceId: string): Promise<string | undefined> {
    try {
      const encrypted = await readFile(this.pathFor(deviceId))
      return this.safeStorage.decryptString(encrypted)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return undefined
      }
      throw error
    }
  }

  async hasSecret(deviceId: string): Promise<boolean> {
    return (await this.getSecret(deviceId)) !== undefined
  }

  async deleteSecret(deviceId: string): Promise<void> {
    await rm(this.pathFor(deviceId), { force: true })
  }
}
