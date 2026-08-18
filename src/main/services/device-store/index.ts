import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { DeviceInput, DeviceProfile } from '../../../shared/types'

export class DeviceValidationError extends Error {}

/**
 * Validates a device profile the same way the original SSHDrop CLI did
 * (see legacy-cli/internal/config/config.go ValidateDevice): non-empty
 * name/host/user, no path-hostile characters in the name, and a sane port
 * range. Kept intentionally simple and dependency-free so it is easy to
 * unit test.
 */
export function validateDeviceInput(input: DeviceInput): void {
  if (!input.name?.trim()) {
    throw new DeviceValidationError('Device name is required')
  }
  if (/[:/\r\n\t]/.test(input.name)) {
    throw new DeviceValidationError("Device name cannot contain ':', '/', tabs, or newlines")
  }
  if (!input.host?.trim()) {
    throw new DeviceValidationError('Hostname or IP address is required')
  }
  if (!input.username?.trim()) {
    throw new DeviceValidationError('SSH username is required')
  }
  if (!Number.isInteger(input.port) || input.port <= 0 || input.port > 65535) {
    throw new DeviceValidationError('SSH port must be between 1 and 65535')
  }
}

interface DeviceStoreFile {
  version: 1
  devices: DeviceProfile[]
}

/**
 * JSON-file backed persistence for saved device profiles. Never stores
 * credential material (passwords/passphrases/keys) - see credential-store
 * for that. Mirrors the on-disk shape used by the legacy Go CLI
 * (~/.config/sshdrop/config.yaml) conceptually, but as JSON since that is
 * dependency-free in Node without adding a YAML parser.
 */
export class DeviceStore {
  private readonly filePath: string
  private cache: DeviceStoreFile | null = null

  constructor(filePath: string) {
    this.filePath = filePath
  }

  private async load(): Promise<DeviceStoreFile> {
    if (this.cache) return this.cache
    try {
      const raw = await readFile(this.filePath, 'utf-8')
      const parsed = JSON.parse(raw) as DeviceStoreFile
      this.cache = { version: 1, devices: parsed.devices ?? [] }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        this.cache = { version: 1, devices: [] }
      } else {
        throw error
      }
    }
    return this.cache
  }

  private async persist(): Promise<void> {
    if (!this.cache) return
    await mkdir(dirname(this.filePath), { recursive: true })
    await writeFile(this.filePath, JSON.stringify(this.cache, null, 2), {
      encoding: 'utf-8',
      mode: 0o600
    })
  }

  async list(): Promise<DeviceProfile[]> {
    const data = await this.load()
    return [...data.devices].sort((a, b) => a.name.localeCompare(b.name))
  }

  async get(id: string): Promise<DeviceProfile | undefined> {
    const data = await this.load()
    return data.devices.find((d) => d.id === id)
  }

  async add(input: DeviceInput): Promise<DeviceProfile> {
    validateDeviceInput(input)
    const data = await this.load()
    const now = new Date().toISOString()
    const device: DeviceProfile = {
      ...input,
      id: randomUUID(),
      source: 'saved',
      createdAt: now,
      updatedAt: now
    }
    data.devices.push(device)
    await this.persist()
    return device
  }

  async update(id: string, changes: Partial<DeviceInput>): Promise<DeviceProfile> {
    const data = await this.load()
    const index = data.devices.findIndex((d) => d.id === id)
    if (index === -1) {
      throw new DeviceValidationError(`No saved device with id ${id}`)
    }
    const merged: DeviceProfile = {
      ...data.devices[index],
      ...changes,
      updatedAt: new Date().toISOString()
    }
    validateDeviceInput(merged)
    data.devices[index] = merged
    await this.persist()
    return merged
  }

  async delete(id: string): Promise<void> {
    const data = await this.load()
    data.devices = data.devices.filter((d) => d.id !== id)
    await this.persist()
  }
}
