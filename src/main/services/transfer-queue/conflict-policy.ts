import type { ConflictResolution } from '../../../shared/types'

/**
 * Given a destination path that already exists and how the user (or a
 * previous "apply to all" choice) resolved a conflict, decides the actual
 * destination path to write to, or `null` when the item should be skipped
 * entirely. Never mutates or overwrites silently: callers must only reach
 * this function once they know the destination exists.
 */
export function resolveConflictPath(
  destinationPath: string,
  resolution: ConflictResolution,
  makeAlternateName: (original: string, attempt: number) => string
): string | null {
  switch (resolution) {
    case 'replace':
      return destinationPath
    case 'skip':
      return null
    case 'keep-both':
      return makeAlternateName(destinationPath, 1)
    default: {
      const exhaustive: never = resolution
      throw new Error(`Unhandled conflict resolution: ${exhaustive}`)
    }
  }
}

/**
 * Default "keep both" naming strategy: `name.ext` -> `name (1).ext`,
 * `name (1).ext` -> `name (2).ext`, matching common desktop file managers.
 */
export function defaultAlternateName(originalPath: string, attempt: number): string {
  const lastSlash = Math.max(originalPath.lastIndexOf('/'), originalPath.lastIndexOf('\\'))
  const dir = lastSlash >= 0 ? originalPath.slice(0, lastSlash + 1) : ''
  const fileName = lastSlash >= 0 ? originalPath.slice(lastSlash + 1) : originalPath

  const dotIndex = fileName.lastIndexOf('.')
  const hasExtension = dotIndex > 0
  const base = hasExtension ? fileName.slice(0, dotIndex) : fileName
  const ext = hasExtension ? fileName.slice(dotIndex) : ''

  return `${dir}${base} (${attempt})${ext}`
}
