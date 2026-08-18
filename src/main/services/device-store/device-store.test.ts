import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DeviceStore, DeviceValidationError, validateDeviceInput } from './index'
import type { DeviceInput } from '../../../shared/types'

const baseInput: DeviceInput = {
  name: 'MacBook Pro',
  host: '192.168.1.20',
  port: 22,
  username: 'billy',
  auth: { method: 'agent' }
}

describe('validateDeviceInput', () => {
  it('accepts a well-formed device', () => {
    expect(() => validateDeviceInput(baseInput)).not.toThrow()
  })

  it('rejects an empty name', () => {
    expect(() => validateDeviceInput({ ...baseInput, name: '  ' })).toThrow(
      DeviceValidationError
    )
  })

  it('rejects a name containing a path separator', () => {
    expect(() => validateDeviceInput({ ...baseInput, name: 'mac/book' })).toThrow(
      DeviceValidationError
    )
  })

  it('rejects an out-of-range port', () => {
    expect(() => validateDeviceInput({ ...baseInput, port: 70000 })).toThrow(
      DeviceValidationError
    )
    expect(() => validateDeviceInput({ ...baseInput, port: 0 })).toThrow(DeviceValidationError)
  })

  it('rejects a missing username', () => {
    expect(() => validateDeviceInput({ ...baseInput, username: '' })).toThrow(
      DeviceValidationError
    )
  })
})

describe('DeviceStore', () => {
  let dir: string
  let store: DeviceStore

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sshdrop-devices-'))
    store = new DeviceStore(join(dir, 'devices.json'))
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('starts empty when no file exists yet', async () => {
    expect(await store.list()).toEqual([])
  })

  it('persists an added device and can list it back sorted by name', async () => {
    await store.add({ ...baseInput, name: 'Zeta' })
    await store.add({ ...baseInput, name: 'Alpha' })

    // A second store instance pointed at the same file simulates an app restart.
    const reopened = new DeviceStore(join(dir, 'devices.json'))
    const list = await reopened.list()
    expect(list.map((d) => d.name)).toEqual(['Alpha', 'Zeta'])
  })

  it('update merges changes and rejects an invalid result', async () => {
    const created = await store.add(baseInput)
    const updated = await store.update(created.id, { host: '10.0.0.5' })
    expect(updated.host).toBe('10.0.0.5')

    await expect(store.update(created.id, { port: -1 })).rejects.toThrow(DeviceValidationError)
  })

  it('delete removes the device', async () => {
    const created = await store.add(baseInput)
    await store.delete(created.id)
    expect(await store.list()).toEqual([])
  })
})
