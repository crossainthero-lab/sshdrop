/**
 * SSH connection service - OWNS all `ssh2.Client` usage.
 *
 * STATUS: interface + not-yet-implemented stub. This is intentionally left
 * for a dedicated follow-up task (architecture/security-focused) covering:
 *   - ssh2 Client connection lifecycle (agent / private key / password auth)
 *   - known_hosts-backed host-key verification, with an IPC round-trip to
 *     the renderer (see `HostKeyPrompt/HostKeyDecision` in shared/types.ts
 *     and the `hostKey:resolve` / `event:hostKeyPromptRequired` channels in
 *     shared/ipc-contract.ts) for unknown/changed keys - NEVER auto-accept.
 *   - connection pooling/reuse per device, reconnect/backoff, disconnect.
 *
 * Do not implement SSH cryptography here - all of that is delegated to the
 * `ssh2` package (already added as a dependency in package.json).
 */
import type { Client } from 'ssh2'
import type { DeviceProfile } from '../../../shared/types'

export interface ConnectResult {
  client: Client
}

export interface SshConnectionService {
  connect(device: DeviceProfile, secret: string | undefined): Promise<ConnectResult>
  disconnect(deviceId: string): Promise<void>
  isConnected(deviceId: string): boolean
}

export class NotImplementedSshConnectionService implements SshConnectionService {
  connect(_device: DeviceProfile, _secret: string | undefined): Promise<ConnectResult> {
    return Promise.reject(
      new Error('SSH connection service is not implemented yet (see ssh-connection/index.ts)')
    )
  }

  disconnect(_deviceId: string): Promise<void> {
    return Promise.resolve()
  }

  isConnected(_deviceId: string): boolean {
    return false
  }
}
