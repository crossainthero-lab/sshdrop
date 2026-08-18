/**
 * Domain model types shared between the Electron main process and the React
 * renderer. This file must never import anything from `electron` or `node:*`
 * so it stays safe to bundle into the renderer.
 */

/** Authentication strategy used to connect to a device over SSH. */
export type AuthMethod = 'agent' | 'privateKey' | 'password'

/** Connection/runtime state of a saved device, as shown on its device card. */
export type DeviceStatus =
  | 'unknown'
  | 'offline'
  | 'connecting'
  | 'online'
  | 'auth-required'
  | 'error'

export interface DeviceAuth {
  method: AuthMethod
  /** Absolute path to a private key file. Only set when method === 'privateKey'. */
  identityFile?: string
  /**
   * Whether a secret (private key passphrase / password) has been saved in
   * OS-backed secure storage (Electron safeStorage) for this device.
   * The renderer never receives the actual secret value.
   */
  hasSavedSecret?: boolean
}

/** A saved SSHDrop device profile (does not include credential material). */
export interface DeviceProfile {
  id: string
  name: string
  host: string
  port: number
  username: string
  auth: DeviceAuth
  /** Remote directory that dropped files are uploaded into by default. */
  remoteInboxPath?: string
  /** Where this profile came from. Imported profiles can be "promoted" to saved. */
  source: 'saved' | 'ssh-config-import'
  createdAt: string
  updatedAt: string
}

export type DeviceInput = Omit<DeviceProfile, 'id' | 'createdAt' | 'updatedAt' | 'source'>

export interface DeviceWithStatus extends DeviceProfile {
  status: DeviceStatus
  lastError?: string
}

/** A single entry returned when listing a remote directory over SFTP. */
export interface RemoteEntry {
  name: string
  path: string
  type: 'file' | 'directory' | 'symlink' | 'other'
  size: number
  modifiedAt: string | null
}

export type TransferDirection = 'upload' | 'download'

export type TransferItemStatus =
  | 'queued'
  | 'transferring'
  | 'verifying'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'skipped'

/** How a completed transfer's integrity was actually established. */
export type VerificationLevel = 'none' | 'size' | 'sha256'

export interface TransferProgress {
  bytesTransferred: number
  totalBytes: number | null
  bytesPerSecond: number
  startedAt: string | null
  elapsedMs: number
  etaMs: number | null
}

export interface TransferItem {
  id: string
  deviceId: string
  deviceName: string
  direction: TransferDirection
  sourcePath: string
  destinationPath: string
  /** True when the item represents a folder being transferred recursively. */
  isDirectory: boolean
  status: TransferItemStatus
  progress: TransferProgress
  verification: VerificationLevel
  error?: string
  createdAt: string
  completedAt?: string
}

/** How to resolve a destination file that already exists. */
export type ConflictResolution = 'replace' | 'keep-both' | 'skip'

export interface ConflictDecisionRequest {
  transferId: string
  destinationPath: string
  existingSize: number
  incomingSize: number | null
}

export interface ConflictDecisionResponse {
  resolution: ConflictResolution
  /** Apply this resolution to all remaining conflicts in the same batch. */
  applyToAll: boolean
}

/** Presented to the user when a host key is unknown or has changed. */
export interface HostKeyPrompt {
  requestId: string
  deviceId: string
  host: string
  port: number
  fingerprint: string
  keyType: string
  changed: boolean
  previousFingerprint?: string
}

export interface HostKeyDecision {
  requestId: string
  trust: boolean
  /** Persist this decision to the known_hosts store for future connections. */
  remember: boolean
}

export interface ReceiverPreferences {
  enabled: boolean
  inboxPath: string
  notifyOnReceive: boolean
  playSound: boolean
  openFolderOnReceive: boolean
}

export interface ReceivedItemSummary {
  id: string
  paths: string[]
  fileCount: number
  fromDeviceName: string | null
  receivedAt: string
}

export interface SshConfigImportCandidate {
  hostAlias: string
  host: string
  port: number
  username: string
  identityFile?: string
  /** True if a saved device already matches this alias (by host+user+port). */
  alreadyImported: boolean
}

export type AppPlatform = 'win32' | 'darwin' | 'linux' | 'other'

export interface AppInfo {
  version: string
  platform: AppPlatform
}
