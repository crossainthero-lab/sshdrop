import { join } from 'node:path'
import { safeStorage } from 'electron'
import { DeviceStore } from './device-store'
import { CredentialStore } from './credential-store'
import { SshConfigImportService } from './ssh-config-import'
import { NotImplementedSshConnectionService, type SshConnectionService } from './ssh-connection'
import { NotImplementedSftpService, type SftpService } from './sftp'
import { TransferQueue } from './transfer-queue'
import { ReceiverPreferencesStore } from './receiver/preferences'
import { NotImplementedInboxWatcher, type InboxWatcher } from './receiver'

/**
 * Central place where every main-process service is constructed and wired
 * together. `main/index.ts` builds exactly one of these at startup and
 * hands it to the IPC handler registration - nothing else should construct
 * services directly, so there is a single source of truth for how they're
 * configured (paths, etc).
 */
export interface ServiceContainer {
  deviceStore: DeviceStore
  credentialStore: CredentialStore
  sshConfigImport: SshConfigImportService
  sshConnection: SshConnectionService
  sftp: SftpService
  transferQueue: TransferQueue
  receiverPreferences: ReceiverPreferencesStore
  inboxWatcher: InboxWatcher
}

export function createServiceContainer(userDataDir: string): ServiceContainer {
  return {
    deviceStore: new DeviceStore(join(userDataDir, 'devices.json')),
    credentialStore: new CredentialStore(join(userDataDir, 'secrets'), safeStorage),
    sshConfigImport: new SshConfigImportService(),
    sshConnection: new NotImplementedSshConnectionService(),
    sftp: new NotImplementedSftpService(),
    transferQueue: new TransferQueue(),
    receiverPreferences: new ReceiverPreferencesStore(join(userDataDir, 'receiver-preferences.json')),
    inboxWatcher: new NotImplementedInboxWatcher()
  }
}
