import type { TransferItem } from '@shared/types'

function formatProgress(item: TransferItem): string {
  if (item.status === 'completed') return 'Complete'
  if (item.status === 'failed') return item.error ?? 'Failed'
  if (item.status === 'cancelled') return 'Cancelled'
  if (item.status === 'queued') return 'Queued'
  const total = item.progress.totalBytes
  if (total) {
    const pct = Math.round((item.progress.bytesTransferred / total) * 100)
    return `${pct}%`
  }
  return item.status
}

export function TransferRow({ item }: { item: TransferItem }): JSX.Element {
  return (
    <div className={`transfer-row transfer-row--${item.status}`}>
      <span className="transfer-row__source">{item.sourcePath}</span>
      <span className="transfer-row__arrow">→</span>
      <span className="transfer-row__device">{item.deviceName}</span>
      <span className="transfer-row__status">{formatProgress(item)}</span>
    </div>
  )
}
