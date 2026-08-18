import { describe, expect, it } from 'vitest'
import {
  TransferQueue,
  computeProgress,
  partialFileName,
  isTerminalStatus
} from './index'
import { defaultAlternateName, resolveConflictPath } from './conflict-policy'

describe('TransferQueue', () => {
  it('enqueues an item in the queued state', () => {
    const queue = new TransferQueue()
    const item = queue.enqueue({
      deviceId: 'd1',
      deviceName: 'MacBook Pro',
      direction: 'upload',
      sourcePath: '/local/chair.3mf',
      destinationPath: '/remote/inbox',
      isDirectory: false
    })
    expect(item.status).toBe('queued')
    expect(queue.list()).toHaveLength(1)
  })

  it('does not allow retrying an item that is not failed/cancelled', () => {
    const queue = new TransferQueue()
    const item = queue.enqueue({
      deviceId: 'd1',
      deviceName: 'MacBook Pro',
      direction: 'upload',
      sourcePath: '/local/a.stl',
      destinationPath: '/remote',
      isDirectory: false
    })
    expect(() => queue.retry(item.id)).toThrow()
  })

  it('resets progress and error when retrying a failed item', () => {
    const queue = new TransferQueue()
    const item = queue.enqueue({
      deviceId: 'd1',
      deviceName: 'Ubuntu PC',
      direction: 'upload',
      sourcePath: '/local/models',
      destinationPath: '/remote',
      isDirectory: true
    })
    queue.markFailed(item.id, 'connection dropped mid-transfer')
    const retried = queue.retry(item.id)
    expect(retried.status).toBe('queued')
    expect(retried.error).toBeUndefined()
    expect(retried.progress.bytesTransferred).toBe(0)
  })

  it('cancel is a no-op once a transfer is already terminal', () => {
    const queue = new TransferQueue()
    const item = queue.enqueue({
      deviceId: 'd1',
      deviceName: 'Ubuntu PC',
      direction: 'download',
      sourcePath: '/remote/log.txt',
      destinationPath: '/local',
      isDirectory: false
    })
    queue.markCompleted(item.id, 'size')
    const afterCancel = queue.cancel(item.id)
    expect(afterCancel.status).toBe('completed')
  })
})

describe('isTerminalStatus', () => {
  it('treats completed/failed/cancelled/skipped as terminal', () => {
    expect(isTerminalStatus('completed')).toBe(true)
    expect(isTerminalStatus('failed')).toBe(true)
    expect(isTerminalStatus('cancelled')).toBe(true)
    expect(isTerminalStatus('skipped')).toBe(true)
    expect(isTerminalStatus('queued')).toBe(false)
    expect(isTerminalStatus('transferring')).toBe(false)
  })
})

describe('partialFileName', () => {
  it('appends the sshdrop-partial suffix', () => {
    expect(partialFileName('chair-v4.3mf')).toBe('chair-v4.3mf.sshdrop-partial')
  })
})

describe('computeProgress', () => {
  it('computes speed and ETA from elapsed time', () => {
    const start = 0
    const now = 2000 // 2 seconds elapsed
    const progress = computeProgress(2_000_000, 10_000_000, start, now)
    expect(progress.bytesTransferred).toBe(2_000_000)
    expect(progress.bytesPerSecond).toBeCloseTo(1_000_000, 5)
    // 8,000,000 bytes remaining at 1,000,000 B/s => 8000ms
    expect(progress.etaMs).toBeCloseTo(8000, 5)
  })

  it('returns a null ETA when total size is unknown', () => {
    const progress = computeProgress(500, null, 0, 1000)
    expect(progress.etaMs).toBeNull()
  })
})

describe('conflict policy', () => {
  it('replace resolves to the same destination path', () => {
    expect(resolveConflictPath('/remote/a.zip', 'replace', defaultAlternateName)).toBe(
      '/remote/a.zip'
    )
  })

  it('skip resolves to null', () => {
    expect(resolveConflictPath('/remote/a.zip', 'skip', defaultAlternateName)).toBeNull()
  })

  it('keep-both appends a (1) suffix before the extension', () => {
    expect(resolveConflictPath('/remote/a.zip', 'keep-both', defaultAlternateName)).toBe(
      '/remote/a (1).zip'
    )
  })

  it('keep-both handles files with no extension', () => {
    expect(defaultAlternateName('/remote/models', 1)).toBe('/remote/models (1)')
  })
})
