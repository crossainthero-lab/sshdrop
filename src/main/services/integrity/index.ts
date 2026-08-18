import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { pipeline } from 'node:stream/promises'

/**
 * Computes a SHA-256 hash of a file by streaming it through the hasher in
 * chunks, so multi-gigabyte files never need to be loaded into memory.
 */
export async function sha256File(filePath: string): Promise<string> {
  const hash = createHash('sha256')
  await pipeline(createReadStream(filePath), hash)
  return hash.digest('hex')
}

export function sha256HexEqual(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase()
}
