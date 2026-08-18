import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import type { TransferItem, TransferItemStatus, TransferProgress } from '../../../shared/types'

const TERMINAL_STATUSES: ReadonlySet<TransferItemStatus> = new Set([
  'completed',
  'failed',
  'cancelled',
  'skipped'
])

export function isTerminalStatus(status: TransferItemStatus): boolean {
  return TERMINAL_STATUSES.has(status)
}

/**
 * Computes a "safe" partial-file name for an in-progress transfer, per the
 * product spec: `filename.ext.sshdrop-partial`. The destination is only
 * renamed into place after the transfer completes and its size (and,
 * optionally, SHA-256) has been verified.
 */
export function partialFileName(destinationFileName: string): string {
  return `${destinationFileName}.sshdrop-partial`
}

export function emptyProgress(): TransferProgress {
  return {
    bytesTransferred: 0,
    totalBytes: null,
    bytesPerSecond: 0,
    startedAt: null,
    elapsedMs: 0,
    etaMs: null
  }
}

/**
 * Given bytes transferred so far and elapsed time, derives speed and an ETA.
 * Pure function so progress math can be unit tested without a real transfer.
 */
export function computeProgress(
  bytesTransferred: number,
  totalBytes: number | null,
  startedAt: number,
  now: number
): TransferProgress {
  const elapsedMs = Math.max(0, now - startedAt)
  const elapsedSeconds = elapsedMs / 1000
  const bytesPerSecond = elapsedSeconds > 0 ? bytesTransferred / elapsedSeconds : 0
  let etaMs: number | null = null
  if (totalBytes !== null && bytesPerSecond > 0) {
    const remaining = Math.max(0, totalBytes - bytesTransferred)
    etaMs = (remaining / bytesPerSecond) * 1000
  }
  return {
    bytesTransferred,
    totalBytes,
    bytesPerSecond,
    startedAt: new Date(startedAt).toISOString(),
    elapsedMs,
    etaMs
  }
}

export interface EnqueueInput {
  deviceId: string
  deviceName: string
  direction: TransferItem['direction']
  sourcePath: string
  destinationPath: string
  isDirectory: boolean
}

export type TransferQueueEvents = {
  updated: [TransferItem]
}

/**
 * In-memory transfer queue: owns the authoritative list of `TransferItem`s
 * and their state transitions (queued -> transferring -> verifying ->
 * completed/failed/cancelled/skipped). It does not move any bytes itself -
 * that is the responsibility of the transfer-worker service, which reads
 * items from here and calls back into `updateProgress`/`markCompleted`/etc.
 * Keeping the queue's state machine separate from I/O makes it possible to
 * unit test retry/cancel/progress logic without a real SSH connection.
 */
export class TransferQueue extends EventEmitter {
  private readonly items = new Map<string, TransferItem>()

  enqueue(input: EnqueueInput): TransferItem {
    const item: TransferItem = {
      id: randomUUID(),
      deviceId: input.deviceId,
      deviceName: input.deviceName,
      direction: input.direction,
      sourcePath: input.sourcePath,
      destinationPath: input.destinationPath,
      isDirectory: input.isDirectory,
      status: 'queued',
      progress: emptyProgress(),
      verification: 'none',
      createdAt: new Date().toISOString()
    }
    this.items.set(item.id, item)
    this.emit('updated', item)
    return item
  }

  list(): TransferItem[] {
    return [...this.items.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  }

  get(id: string): TransferItem | undefined {
    return this.items.get(id)
  }

  private update(id: string, changes: Partial<TransferItem>): TransferItem {
    const existing = this.items.get(id)
    if (!existing) {
      throw new Error(`No transfer item with id ${id}`)
    }
    const updated = { ...existing, ...changes }
    this.items.set(id, updated)
    this.emit('updated', updated)
    return updated
  }

  markTransferring(id: string): TransferItem {
    return this.update(id, { status: 'transferring' })
  }

  updateProgress(id: string, progress: TransferProgress): TransferItem {
    return this.update(id, { progress })
  }

  markCompleted(id: string, verification: TransferItem['verification']): TransferItem {
    return this.update(id, {
      status: 'completed',
      verification,
      completedAt: new Date().toISOString()
    })
  }

  markFailed(id: string, error: string): TransferItem {
    return this.update(id, { status: 'failed', error })
  }

  markSkipped(id: string): TransferItem {
    return this.update(id, { status: 'skipped' })
  }

  /**
   * Requests cancellation of a transfer. Only queued/transferring/verifying
   * items can be cancelled; terminal items are left untouched.
   */
  cancel(id: string): TransferItem {
    const existing = this.items.get(id)
    if (!existing) {
      throw new Error(`No transfer item with id ${id}`)
    }
    if (isTerminalStatus(existing.status)) {
      return existing
    }
    return this.update(id, { status: 'cancelled' })
  }

  /**
   * Re-queues a failed or cancelled transfer as a fresh queued item so it
   * can be picked up by the worker again, resetting progress/verification.
   */
  retry(id: string): TransferItem {
    const existing = this.items.get(id)
    if (!existing) {
      throw new Error(`No transfer item with id ${id}`)
    }
    if (existing.status !== 'failed' && existing.status !== 'cancelled') {
      throw new Error(`Transfer ${id} is not in a retryable state (${existing.status})`)
    }
    return this.update(id, {
      status: 'queued',
      progress: emptyProgress(),
      verification: 'none',
      error: undefined,
      completedAt: undefined
    })
  }
}
