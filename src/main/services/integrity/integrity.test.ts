import { createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { sha256File, sha256HexEqual } from './index'

describe('sha256File', () => {
  let dir: string

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'sshdrop-integrity-'))
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('matches a hash computed directly from the same bytes', async () => {
    const content = Buffer.from('SSHDrop streaming integrity test payload'.repeat(1000))
    const filePath = join(dir, 'payload.bin')
    await writeFile(filePath, content)

    const expected = createHash('sha256').update(content).digest('hex')
    const actual = await sha256File(filePath)

    expect(actual).toBe(expected)
  })

  it('produces different hashes for different content', async () => {
    const fileA = join(dir, 'a.bin')
    const fileB = join(dir, 'b.bin')
    await writeFile(fileA, 'contents A')
    await writeFile(fileB, 'contents B')

    const hashA = await sha256File(fileA)
    const hashB = await sha256File(fileB)

    expect(hashA).not.toBe(hashB)
  })
})

describe('sha256HexEqual', () => {
  it('compares case-insensitively', () => {
    expect(sha256HexEqual('ABCDEF', 'abcdef')).toBe(true)
    expect(sha256HexEqual('abcdef', 'abcdee')).toBe(false)
  })
})
