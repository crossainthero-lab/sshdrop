/**
 * Receiver / inbox watcher - Mode 2 (SSHDrop <-> SSHDrop) of the product
 * spec. Watches the configured SSHDrop Inbox directory (see
 * platform-integration/index.ts `defaultInboxPath`) for files/folders that
 * land there via an *incoming* SFTP transfer from another SSHDrop instance,
 * debounces until a transfer looks complete (e.g. no `.sshdrop-partial`
 * siblings and size has stopped changing), then emits a
 * `ReceivedItemSummary` for the notifications service to show.
 *
 * STATUS: interface + not-yet-implemented stub, left for a dedicated
 * follow-up task. Sender -> SSH/SFTP -> receiver's SSHDrop Inbox -> this
 * local file watcher -> notification. Do not invent a second network
 * transfer protocol; SSH/SFTP already is the transport.
 */
import type { ReceivedItemSummary, ReceiverPreferences } from '../../../shared/types'

export interface InboxWatcher {
  start(preferences: ReceiverPreferences): Promise<void>
  stop(): Promise<void>
  onItemsReceived(listener: (summary: ReceivedItemSummary) => void): () => void
}

export class NotImplementedInboxWatcher implements InboxWatcher {
  start(_preferences: ReceiverPreferences): Promise<void> {
    return Promise.resolve()
  }

  stop(): Promise<void> {
    return Promise.resolve()
  }

  onItemsReceived(_listener: (summary: ReceivedItemSummary) => void): () => void {
    return () => {}
  }
}
