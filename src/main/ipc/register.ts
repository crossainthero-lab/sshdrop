import { type BrowserWindow, type IpcMain, dialog, shell } from 'electron'
import { IpcInvokeChannels, type IpcInvokeChannel, type IpcRequest } from '../../shared/ipc-contract'
import { IpcEventChannels } from '../../shared/ipc-contract'
import type { AppInfo, DeviceWithStatus } from '../../shared/types'
import type { ServiceContainer } from '../services/container'
import { toAppPlatform } from '../services/platform-integration'

/**
 * Registers exactly the handlers declared in `IpcInvokeChannels` - the
 * renderer cannot reach anything else. Every payload is whatever shape the
 * shared contract declares; handlers should still treat renderer input as
 * untrusted (e.g. device ids are looked up, never used to build shell
 * commands or unescaped paths).
 */
export function registerIpcHandlers(
  ipcMain: IpcMain,
  getWindow: () => BrowserWindow | null,
  services: ServiceContainer,
  appVersion: string
): void {
  const handle = <C extends IpcInvokeChannel>(
    channel: C,
    handler: (payload: IpcRequest<C>) => Promise<unknown> | unknown
  ): void => {
    ipcMain.handle(channel, (_event, payload) => handler(payload))
  }

  handle(IpcInvokeChannels.getAppInfo, (): AppInfo => ({
    version: appVersion,
    platform: toAppPlatform(process.platform)
  }))

  // --- Devices --------------------------------------------------------
  handle(IpcInvokeChannels.listDevices, async (): Promise<DeviceWithStatus[]> => {
    const devices = await services.deviceStore.list()
    return devices.map((device) => ({
      ...device,
      status: services.sshConnection.isConnected(device.id) ? 'online' : 'offline'
    }))
  })

  handle(IpcInvokeChannels.addDevice, (input) => services.deviceStore.add(input))

  handle(IpcInvokeChannels.updateDevice, ({ id, changes }) =>
    services.deviceStore.update(id, changes)
  )

  handle(IpcInvokeChannels.deleteDevice, async ({ id }) => {
    await services.deviceStore.delete(id)
    await services.credentialStore.deleteSecret(id)
  })

  handle(IpcInvokeChannels.testConnection, async ({ id }) => {
    const device = await services.deviceStore.get(id)
    if (!device) return { ok: false, message: 'Unknown device' }
    try {
      const secret = await services.credentialStore.getSecret(id)
      await services.sshConnection.connect(device, secret)
      return { ok: true, message: 'Connected successfully' }
    } catch (error) {
      return { ok: false, message: (error as Error).message }
    }
  })

  handle(IpcInvokeChannels.connectDevice, async ({ id }) => {
    const device = await services.deviceStore.get(id)
    if (!device) throw new Error('Unknown device')
    const secret = await services.credentialStore.getSecret(id)
    await services.sshConnection.connect(device, secret)
    const status: DeviceWithStatus = { ...device, status: 'online' }
    return status
  })

  handle(IpcInvokeChannels.disconnectDevice, ({ id }) => services.sshConnection.disconnect(id))

  handle(IpcInvokeChannels.importSshConfigCandidates, async () => {
    const existingDevices = await services.deviceStore.list()
    return services.sshConfigImport.listCandidates(existingDevices)
  })

  handle(IpcInvokeChannels.importSshConfigDevice, async ({ hostAlias }) => {
    const input = await services.sshConfigImport.getDeviceInput(hostAlias)
    return services.deviceStore.add(input)
  })

  handle(IpcInvokeChannels.setDeviceSecret, ({ id, secret }) =>
    services.credentialStore.setSecret(id, secret)
  )

  // --- Remote filesystem (SFTP) ---------------------------------------
  handle(IpcInvokeChannels.listRemoteDirectory, ({ deviceId, path }) =>
    services.sftp.list(deviceId, path)
  )
  handle(IpcInvokeChannels.createRemoteDirectory, ({ deviceId, path }) =>
    services.sftp.mkdir(deviceId, path)
  )
  handle(IpcInvokeChannels.renameRemotePath, ({ deviceId, fromPath, toPath }) =>
    services.sftp.rename(deviceId, fromPath, toPath)
  )
  handle(IpcInvokeChannels.deleteRemotePath, ({ deviceId, path, recursive }) =>
    services.sftp.remove(deviceId, path, recursive)
  )

  // --- Local filesystem helpers ----------------------------------------
  handle(IpcInvokeChannels.pickLocalFiles, async () => {
    const window = getWindow()
    if (!window) return []
    const result = await dialog.showOpenDialog(window, {
      properties: ['openFile', 'multiSelections']
    })
    return result.canceled ? [] : result.filePaths
  })

  handle(IpcInvokeChannels.pickLocalDirectory, async () => {
    const window = getWindow()
    if (!window) return []
    const result = await dialog.showOpenDialog(window, {
      properties: ['openDirectory', 'multiSelections']
    })
    return result.canceled ? [] : result.filePaths
  })

  handle(IpcInvokeChannels.pickLocalDestination, async () => {
    const window = getWindow()
    if (!window) return null
    const result = await dialog.showOpenDialog(window, { properties: ['openDirectory'] })
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0]
  })

  handle(IpcInvokeChannels.showItemInFolder, ({ path }) => {
    shell.showItemInFolder(path)
  })

  handle(IpcInvokeChannels.openPath, async ({ path }) => {
    const error = await shell.openPath(path)
    if (error) throw new Error(error)
  })

  // --- Transfers ---------------------------------------------------------
  handle(IpcInvokeChannels.enqueueUpload, async ({ deviceId, localPaths, remoteDirectory }) => {
    const device = await services.deviceStore.get(deviceId)
    const deviceName = device?.name ?? 'Unknown device'
    return localPaths.map((localPath) => {
      const item = services.transferQueue.enqueue({
        deviceId,
        deviceName,
        direction: 'upload',
        sourcePath: localPath,
        destinationPath: remoteDirectory,
        isDirectory: false
      })
      // Transfer worker is not implemented yet in this scaffold - fail
      // fast with a clear message instead of leaving items stuck at
      // "queued" forever.
      return services.transferQueue.markFailed(
        item.id,
        'Transfer worker is not implemented yet'
      )
    })
  })

  handle(
    IpcInvokeChannels.enqueueDownload,
    async ({ deviceId, remotePaths, localDirectory }) => {
      const device = await services.deviceStore.get(deviceId)
      const deviceName = device?.name ?? 'Unknown device'
      return remotePaths.map((remotePath) => {
        const item = services.transferQueue.enqueue({
          deviceId,
          deviceName,
          direction: 'download',
          sourcePath: remotePath,
          destinationPath: localDirectory,
          isDirectory: false
        })
        return services.transferQueue.markFailed(
          item.id,
          'Transfer worker is not implemented yet'
        )
      })
    }
  )

  handle(IpcInvokeChannels.cancelTransfer, ({ transferId }) =>
    services.transferQueue.cancel(transferId)
  )
  handle(IpcInvokeChannels.retryTransfer, ({ transferId }) =>
    services.transferQueue.retry(transferId)
  )
  handle(IpcInvokeChannels.listTransfers, () => services.transferQueue.list())
  handle(IpcInvokeChannels.resolveConflict, () => {
    // No in-flight worker produces conflict prompts yet; accepted as a
    // future extension point once transfer-worker exists.
  })

  // --- Host key trust ------------------------------------------------
  handle(IpcInvokeChannels.resolveHostKeyPrompt, () => {
    // No in-flight connection produces host-key prompts yet (see
    // ssh-connection/index.ts). Accepted as a future extension point.
  })

  // --- Receiver / inbox ------------------------------------------------
  handle(IpcInvokeChannels.getReceiverPreferences, () => services.receiverPreferences.load())
  handle(IpcInvokeChannels.setReceiverPreferences, (changes) =>
    services.receiverPreferences.update(changes)
  )
  handle(IpcInvokeChannels.listRecentReceived, () => [])

  // Forward transfer-queue state changes to the renderer.
  services.transferQueue.on('updated', (item) => {
    getWindow()?.webContents.send(IpcEventChannels.transferUpdated, item)
  })
}
