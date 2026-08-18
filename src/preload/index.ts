import { contextBridge, ipcRenderer } from 'electron'
import {
  IpcInvokeChannels,
  IpcEventChannels,
  type IpcInvokeChannel,
  type IpcRequest,
  type IpcResponse
} from '../shared/ipc-contract'
import type { IpcEventChannel } from '../shared/ipc-contract'
import type { IpcEventPayload } from '../shared/ipc-events'

/**
 * Thin, typed wrapper around `ipcRenderer.invoke`. Only channels declared in
 * `IpcInvokeChannels` can be called — there is no generic passthrough, so the
 * renderer can never invent an arbitrary IPC channel at runtime.
 */
function invoke<C extends IpcInvokeChannel>(
  channel: C,
  payload: IpcRequest<C>
): Promise<IpcResponse<C>> {
  return ipcRenderer.invoke(channel, payload)
}

/**
 * Subscribes to a typed main -> renderer event channel and returns an
 * unsubscribe function. Listeners are stripped of the raw IpcRendererEvent
 * so renderer code only ever sees plain, serializable payloads.
 */
function on<C extends IpcEventChannel>(
  channel: C,
  listener: (payload: IpcEventPayload<C>) => void
): () => void {
  const wrapped = (_event: Electron.IpcRendererEvent, payload: IpcEventPayload<C>): void =>
    listener(payload)
  ipcRenderer.on(channel, wrapped)
  return () => {
    ipcRenderer.removeListener(channel, wrapped)
  }
}

/**
 * The complete, narrow API exposed to the renderer. Nothing else from
 * `electron` or `node:*` is reachable from renderer code — see
 * `src/renderer/src/env.d.ts` for the matching type declaration.
 */
const sshdropApi = {
  app: {
    getInfo: () => invoke(IpcInvokeChannels.getAppInfo, undefined)
  },
  devices: {
    list: () => invoke(IpcInvokeChannels.listDevices, undefined),
    add: (input: IpcRequest<typeof IpcInvokeChannels.addDevice>) =>
      invoke(IpcInvokeChannels.addDevice, input),
    update: (input: IpcRequest<typeof IpcInvokeChannels.updateDevice>) =>
      invoke(IpcInvokeChannels.updateDevice, input),
    delete: (id: string) => invoke(IpcInvokeChannels.deleteDevice, { id }),
    testConnection: (id: string) => invoke(IpcInvokeChannels.testConnection, { id }),
    connect: (id: string) => invoke(IpcInvokeChannels.connectDevice, { id }),
    disconnect: (id: string) => invoke(IpcInvokeChannels.disconnectDevice, { id }),
    importSshConfigCandidates: () =>
      invoke(IpcInvokeChannels.importSshConfigCandidates, undefined),
    importSshConfigDevice: (hostAlias: string) =>
      invoke(IpcInvokeChannels.importSshConfigDevice, { hostAlias }),
    setSecret: (id: string, secret: string) =>
      invoke(IpcInvokeChannels.setDeviceSecret, { id, secret })
  },
  remoteFs: {
    list: (deviceId: string, path: string) =>
      invoke(IpcInvokeChannels.listRemoteDirectory, { deviceId, path }),
    mkdir: (deviceId: string, path: string) =>
      invoke(IpcInvokeChannels.createRemoteDirectory, { deviceId, path }),
    rename: (deviceId: string, fromPath: string, toPath: string) =>
      invoke(IpcInvokeChannels.renameRemotePath, { deviceId, fromPath, toPath }),
    delete: (deviceId: string, path: string, recursive: boolean) =>
      invoke(IpcInvokeChannels.deleteRemotePath, { deviceId, path, recursive })
  },
  localFs: {
    pickFiles: () => invoke(IpcInvokeChannels.pickLocalFiles, undefined),
    pickDirectory: () => invoke(IpcInvokeChannels.pickLocalDirectory, undefined),
    pickDestination: () => invoke(IpcInvokeChannels.pickLocalDestination, undefined),
    showItemInFolder: (path: string) => invoke(IpcInvokeChannels.showItemInFolder, { path }),
    openPath: (path: string) => invoke(IpcInvokeChannels.openPath, { path })
  },
  transfers: {
    enqueueUpload: (input: IpcRequest<typeof IpcInvokeChannels.enqueueUpload>) =>
      invoke(IpcInvokeChannels.enqueueUpload, input),
    enqueueDownload: (input: IpcRequest<typeof IpcInvokeChannels.enqueueDownload>) =>
      invoke(IpcInvokeChannels.enqueueDownload, input),
    cancel: (transferId: string) => invoke(IpcInvokeChannels.cancelTransfer, { transferId }),
    retry: (transferId: string) => invoke(IpcInvokeChannels.retryTransfer, { transferId }),
    list: () => invoke(IpcInvokeChannels.listTransfers, undefined),
    resolveConflict: (input: IpcRequest<typeof IpcInvokeChannels.resolveConflict>) =>
      invoke(IpcInvokeChannels.resolveConflict, input)
  },
  hostKey: {
    resolve: (input: IpcRequest<typeof IpcInvokeChannels.resolveHostKeyPrompt>) =>
      invoke(IpcInvokeChannels.resolveHostKeyPrompt, input)
  },
  receiver: {
    getPreferences: () => invoke(IpcInvokeChannels.getReceiverPreferences, undefined),
    setPreferences: (input: IpcRequest<typeof IpcInvokeChannels.setReceiverPreferences>) =>
      invoke(IpcInvokeChannels.setReceiverPreferences, input),
    listRecent: () => invoke(IpcInvokeChannels.listRecentReceived, undefined)
  },
  events: {
    onDeviceStatusChanged: (listener: (payload: IpcEventPayload<'event:deviceStatusChanged'>) => void) =>
      on(IpcEventChannels.deviceStatusChanged, listener),
    onTransferUpdated: (listener: (payload: IpcEventPayload<'event:transferUpdated'>) => void) =>
      on(IpcEventChannels.transferUpdated, listener),
    onTransferProgress: (listener: (payload: IpcEventPayload<'event:transferProgress'>) => void) =>
      on(IpcEventChannels.transferProgress, listener),
    onConflictDecisionRequired: (
      listener: (payload: IpcEventPayload<'event:conflictDecisionRequired'>) => void
    ) => on(IpcEventChannels.conflictDecisionRequired, listener),
    onHostKeyPromptRequired: (
      listener: (payload: IpcEventPayload<'event:hostKeyPromptRequired'>) => void
    ) => on(IpcEventChannels.hostKeyPromptRequired, listener),
    onItemsReceived: (listener: (payload: IpcEventPayload<'event:itemsReceived'>) => void) =>
      on(IpcEventChannels.itemsReceived, listener)
  }
} as const

export type SshdropApi = typeof sshdropApi

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('sshdrop', sshdropApi)
  } catch (error) {
    console.error('Failed to expose SSHDrop preload API', error)
  }
} else {
  // contextIsolation is mandatory; this branch should be unreachable in
  // production. Fail loudly instead of silently attaching to `window`.
  throw new Error('SSHDrop requires contextIsolation to be enabled')
}
