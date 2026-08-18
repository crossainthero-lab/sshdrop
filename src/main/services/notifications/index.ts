import { Notification } from 'electron'
import type { ReceivedItemSummary } from '../../../shared/types'

/**
 * Wraps Electron's `Notification` so the rest of the app depends on a small
 * typed surface instead of the raw Electron API. `Notification.isSupported()`
 * is false in some CI/headless environments, so callers must not assume a
 * notification was actually shown.
 */
export function notifyItemsReceived(
  summary: ReceivedItemSummary,
  onClick?: () => void
): Notification | null {
  if (!Notification.isSupported()) return null

  const title = 'SSHDrop'
  const from = summary.fromDeviceName ?? 'a device'
  const body =
    summary.fileCount === 1
      ? `1 file received from ${from}`
      : `${summary.fileCount} files received from ${from}`

  const notification = new Notification({
    title,
    body,
    // Actions are best-effort: supported on macOS/Linux, ignored on
    // platforms/notification-center configurations that don't support them.
    actions: [
      { type: 'button', text: 'Open' },
      { type: 'button', text: 'Show in Folder' }
    ]
  })

  if (onClick) {
    notification.on('click', onClick)
    notification.on('action', onClick)
  }

  notification.show()
  return notification
}
