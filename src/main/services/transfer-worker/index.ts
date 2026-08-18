/**
 * Transfer worker - executes queued `TransferItem`s by streaming bytes
 * through the sftp service and reporting progress back to transfer-queue.
 *
 * STATUS: interface + not-yet-implemented stub. Follow-up task should:
 *   - Stream local<->remote using fs.createReadStream/WriteStream and the
 *     sftp service's streaming handles - never read a whole file into a
 *     Buffer, and never send file bytes through renderer IPC.
 *   - Write to `<destination>.sshdrop-partial` (see
 *     transfer-queue/index.ts `partialFileName`), then verify size (and
 *     optionally SHA-256 via the integrity service) before an atomic
 *     rename into place.
 *   - Recurse into directories for folder transfers.
 *   - Support cancellation (abort the stream) and retry (re-enqueue).
 *   - Call `transferQueue.updateProgress(...)` at a reasonable interval
 *     using `computeProgress` from transfer-queue/index.ts.
 */
import type { TransferItem } from '../../../shared/types'

export interface TransferWorker {
  run(item: TransferItem, signal: AbortSignal): Promise<void>
}

export class NotImplementedTransferWorker implements TransferWorker {
  run(): Promise<void> {
    return Promise.reject(
      new Error('Transfer worker is not implemented yet (see transfer-worker/index.ts)')
    )
  }
}
