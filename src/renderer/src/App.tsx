import { useEffect, useState } from 'react'
import type { DeviceWithStatus, TransferItem } from '@shared/types'
import { DeviceCard } from './components/DeviceCard'
import { TransferRow } from './components/TransferRow'

export function App(): JSX.Element {
  const [devices, setDevices] = useState<DeviceWithStatus[]>([])
  const [transfers, setTransfers] = useState<TransferItem[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    window.sshdrop.devices
      .list()
      .then((list) => {
        if (!cancelled) setDevices(list)
      })
      .catch((err: Error) => setError(err.message))

    window.sshdrop.transfers
      .list()
      .then((list) => {
        if (!cancelled) setTransfers(list)
      })
      .catch((err: Error) => setError(err.message))

    const unsubscribe = window.sshdrop.events.onTransferUpdated((updated) => {
      setTransfers((current) => {
        const index = current.findIndex((item) => item.id === updated.id)
        if (index === -1) return [...current, updated]
        const next = [...current]
        next[index] = updated
        return next
      })
    })

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  return (
    <div className="app">
      <header className="app-header">
        <h1>SSHDrop</h1>
      </header>

      {error && <div className="banner banner-error">{error}</div>}

      <section className="section">
        <h2>Your Devices</h2>
        {devices.length === 0 ? (
          <p className="empty-state">
            No devices yet. Add a computer to start dropping files onto it.
          </p>
        ) : (
          <div className="device-grid">
            {devices.map((device) => (
              <DeviceCard key={device.id} device={device} />
            ))}
          </div>
        )}
      </section>

      <section className="section">
        <h2>Recent Transfers</h2>
        {transfers.length === 0 ? (
          <p className="empty-state">Nothing transferred yet.</p>
        ) : (
          <div className="transfer-list">
            {transfers.map((item) => (
              <TransferRow key={item.id} item={item} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
