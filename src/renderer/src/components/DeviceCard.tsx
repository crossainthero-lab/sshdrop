import type { DeviceWithStatus } from '@shared/types'

const STATUS_LABEL: Record<DeviceWithStatus['status'], string> = {
  unknown: 'Unknown',
  offline: 'Offline',
  connecting: 'Connecting…',
  online: 'Online',
  'auth-required': 'Authentication required',
  error: 'Connection error'
}

export function DeviceCard({ device }: { device: DeviceWithStatus }): JSX.Element {
  return (
    <div className={`device-card device-card--${device.status}`}>
      <div className="device-card__name">{device.name}</div>
      <div className="device-card__status">{STATUS_LABEL[device.status]}</div>
      <div className="device-card__drop-target">Drop files here</div>
    </div>
  )
}
