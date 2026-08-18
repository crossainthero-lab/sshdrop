/**
 * The ONLY contract that may cross the renderer <-> main process boundary.
 *
 * Rules:
 *  - The renderer never gets direct access to Node.js or Electron APIs.
 *  - `preload/index.ts` implements `window.sshdrop` using exactly the shape
 *    defined by `SshdropApi` below, calling `ipcRenderer.invoke`/`.on` for
 *    the channels declared here — nothing else is exposed.
 *  - `main/ipc/register.ts` registers one `ipcMain.handle` per entry in
 *    `IpcInvokeChannels` and validates every payload before touching any
 *    service. Never trust renderer input.
 *  - Renderer -> main is always `invoke` (request/response). Main -> renderer
 *    is always a subscription over one of the `IpcEventChannels`.
 */

import type {
  AppInfo,
  ConflictDecisionResponse,
  DeviceInput,
  DeviceProfile,
  DeviceWithStatus,
  HostKeyDecision,
  ReceivedItemSummary,
  ReceiverPreferences,
  RemoteEntry,
  SshConfigImportCandidate,
  TransferItem
} from './types'

/** Renderer -> main request/response channels (ipcRenderer.invoke). */
export const IpcInvokeChannels = {
  // App
  getAppInfo: 'app:getAppInfo',

  // Devices
  listDevices: 'devices:list',
  addDevice: 'devices:add',
  updateDevice: 'devices:update',
  deleteDevice: 'devices:delete',
  testConnection: 'devices:testConnection',
  connectDevice: 'devices:connect',
  disconnectDevice: 'devices:disconnect',
  importSshConfigCandidates: 'devices:importSshConfigCandidates',
  importSshConfigDevice: 'devices:importSshConfigDevice',
  setDeviceSecret: 'devices:setSecret',

  // Remote filesystem browsing (SFTP)
  listRemoteDirectory: 'remoteFs:list',
  createRemoteDirectory: 'remoteFs:mkdir',
  renameRemotePath: 'remoteFs:rename',
  deleteRemotePath: 'remoteFs:delete',

  // Local filesystem helpers (dialogs, reveal)
  pickLocalFiles: 'localFs:pickFiles',
  pickLocalDirectory: 'localFs:pickDirectory',
  pickLocalDestination: 'localFs:pickDestination',
  showItemInFolder: 'localFs:showItemInFolder',
  openPath: 'localFs:openPath',

  // Transfers
  enqueueUpload: 'transfer:enqueueUpload',
  enqueueDownload: 'transfer:enqueueDownload',
  cancelTransfer: 'transfer:cancel',
  retryTransfer: 'transfer:retry',
  listTransfers: 'transfer:list',
  resolveConflict: 'transfer:resolveConflict',

  // Host key trust decisions
  resolveHostKeyPrompt: 'hostKey:resolve',

  // Receiver / inbox
  getReceiverPreferences: 'receiver:getPreferences',
  setReceiverPreferences: 'receiver:setPreferences',
  listRecentReceived: 'receiver:listRecent'
} as const

/** Main -> renderer push/subscription channels (ipcRenderer.on). */
export const IpcEventChannels = {
  deviceStatusChanged: 'event:deviceStatusChanged',
  transferUpdated: 'event:transferUpdated',
  transferProgress: 'event:transferProgress',
  conflictDecisionRequired: 'event:conflictDecisionRequired',
  hostKeyPromptRequired: 'event:hostKeyPromptRequired',
  itemsReceived: 'event:itemsReceived'
} as const

export type IpcInvokeChannel = (typeof IpcInvokeChannels)[keyof typeof IpcInvokeChannels]
export type IpcEventChannel = (typeof IpcEventChannels)[keyof typeof IpcEventChannels]

/**
 * Request/response payload map for every invoke channel. Used to type both
 * the preload bridge and the main-process handlers so they can never drift.
 */
export interface IpcRequestMap {
  [IpcInvokeChannels.getAppInfo]: { request: void; response: AppInfo }

  [IpcInvokeChannels.listDevices]: { request: void; response: DeviceWithStatus[] }
  [IpcInvokeChannels.addDevice]: { request: DeviceInput; response: DeviceProfile }
  [IpcInvokeChannels.updateDevice]: {
    request: { id: string; changes: Partial<DeviceInput> }
    response: DeviceProfile
  }
  [IpcInvokeChannels.deleteDevice]: { request: { id: string }; response: void }
  [IpcInvokeChannels.testConnection]: {
    request: { id: string }
    response: { ok: boolean; message: string }
  }
  [IpcInvokeChannels.connectDevice]: { request: { id: string }; response: DeviceWithStatus }
  [IpcInvokeChannels.disconnectDevice]: { request: { id: string }; response: void }
  [IpcInvokeChannels.importSshConfigCandidates]: {
    request: void
    response: SshConfigImportCandidate[]
  }
  [IpcInvokeChannels.importSshConfigDevice]: {
    request: { hostAlias: string }
    response: DeviceProfile
  }
  [IpcInvokeChannels.setDeviceSecret]: {
    request: { id: string; secret: string }
    response: void
  }

  [IpcInvokeChannels.listRemoteDirectory]: {
    request: { deviceId: string; path: string }
    response: RemoteEntry[]
  }
  [IpcInvokeChannels.createRemoteDirectory]: {
    request: { deviceId: string; path: string }
    response: void
  }
  [IpcInvokeChannels.renameRemotePath]: {
    request: { deviceId: string; fromPath: string; toPath: string }
    response: void
  }
  [IpcInvokeChannels.deleteRemotePath]: {
    request: { deviceId: string; path: string; recursive: boolean }
    response: void
  }

  [IpcInvokeChannels.pickLocalFiles]: { request: void; response: string[] }
  [IpcInvokeChannels.pickLocalDirectory]: { request: void; response: string[] }
  [IpcInvokeChannels.pickLocalDestination]: { request: void; response: string | null }
  [IpcInvokeChannels.showItemInFolder]: { request: { path: string }; response: void }
  [IpcInvokeChannels.openPath]: { request: { path: string }; response: void }

  [IpcInvokeChannels.enqueueUpload]: {
    request: { deviceId: string; localPaths: string[]; remoteDirectory: string }
    response: TransferItem[]
  }
  [IpcInvokeChannels.enqueueDownload]: {
    request: { deviceId: string; remotePaths: string[]; localDirectory: string }
    response: TransferItem[]
  }
  [IpcInvokeChannels.cancelTransfer]: { request: { transferId: string }; response: void }
  [IpcInvokeChannels.retryTransfer]: { request: { transferId: string }; response: TransferItem }
  [IpcInvokeChannels.listTransfers]: { request: void; response: TransferItem[] }
  [IpcInvokeChannels.resolveConflict]: {
    request: ConflictDecisionResponse & { transferId: string }
    response: void
  }

  [IpcInvokeChannels.resolveHostKeyPrompt]: { request: HostKeyDecision; response: void }

  [IpcInvokeChannels.getReceiverPreferences]: { request: void; response: ReceiverPreferences }
  [IpcInvokeChannels.setReceiverPreferences]: {
    request: Partial<ReceiverPreferences>
    response: ReceiverPreferences
  }
  [IpcInvokeChannels.listRecentReceived]: { request: void; response: ReceivedItemSummary[] }
}

export type IpcRequest<C extends IpcInvokeChannel> = IpcRequestMap[C]['request']
export type IpcResponse<C extends IpcInvokeChannel> = IpcRequestMap[C]['response']
