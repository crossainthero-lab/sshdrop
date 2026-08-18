import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { ReceiverPreferences } from '../../../shared/types'
import { defaultInboxPath } from '../platform-integration'

export function defaultReceiverPreferences(): ReceiverPreferences {
  return {
    enabled: true,
    inboxPath: defaultInboxPath(),
    notifyOnReceive: true,
    playSound: false,
    openFolderOnReceive: false
  }
}

/** JSON-file backed store for Receiver preferences (inbox path, notify/sound/open-folder). */
export class ReceiverPreferencesStore {
  private readonly filePath: string
  private cache: ReceiverPreferences | null = null

  constructor(filePath: string) {
    this.filePath = filePath
  }

  async load(): Promise<ReceiverPreferences> {
    if (this.cache) return this.cache

    let loaded: ReceiverPreferences
    try {
      const raw = await readFile(this.filePath, 'utf-8')
      loaded = { ...defaultReceiverPreferences(), ...JSON.parse(raw) }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        loaded = defaultReceiverPreferences()
      } else {
        throw error
      }
    }
    this.cache = loaded
    return loaded
  }

  async update(changes: Partial<ReceiverPreferences>): Promise<ReceiverPreferences> {
    const current = await this.load()
    this.cache = { ...current, ...changes }
    await mkdir(dirname(this.filePath), { recursive: true })
    await writeFile(this.filePath, JSON.stringify(this.cache, null, 2), 'utf-8')
    return this.cache
  }
}
