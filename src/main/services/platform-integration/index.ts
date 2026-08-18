import { homedir } from 'node:os'
import { join } from 'node:path'
import type { AppPlatform } from '../../../shared/types'

/** Normalizes Node's process.platform into the small set SSHDrop cares about. */
export function toAppPlatform(platform: NodeJS.Platform): AppPlatform {
  if (platform === 'win32' || platform === 'darwin' || platform === 'linux') {
    return platform
  }
  return 'other'
}

/**
 * Default SSHDrop Receiver inbox directory per platform, per the product
 * spec (Windows: Downloads\SSHDrop, macOS/Linux: ~/Downloads/SSHDrop).
 * Users can override this in Receiver preferences.
 */
export function defaultInboxPath(platform: NodeJS.Platform = process.platform): string {
  const home = homedir()
  switch (platform) {
    case 'win32':
      return join(home, 'Downloads', 'SSHDrop')
    case 'darwin':
    case 'linux':
    default:
      return join(home, 'Downloads', 'SSHDrop')
  }
}

/**
 * Extensions SSHDrop Receiver must never auto-execute/auto-open, even when
 * "open folder after receive" is enabled. This list intentionally errs
 * broad; it governs a convenience action only, never a security boundary
 * by itself.
 */
const NEVER_AUTO_OPEN_EXTENSIONS = new Set([
  '.exe',
  '.msi',
  '.bat',
  '.cmd',
  '.ps1',
  '.sh',
  '.command',
  '.app',
  '.dmg',
  '.pkg',
  '.deb',
  '.appimage',
  '.scr',
  '.vbs',
  '.js',
  '.jar'
])

export function isSafeToAutoOpen(filePath: string): boolean {
  const lower = filePath.toLowerCase()
  for (const ext of NEVER_AUTO_OPEN_EXTENSIONS) {
    if (lower.endsWith(ext)) return false
  }
  return true
}
