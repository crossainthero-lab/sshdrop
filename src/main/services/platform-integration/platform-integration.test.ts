import { describe, expect, it } from 'vitest'
import { defaultInboxPath, isSafeToAutoOpen, toAppPlatform } from './index'

describe('defaultInboxPath', () => {
  it('uses Downloads/SSHDrop on Windows', () => {
    expect(defaultInboxPath('win32')).toMatch(/Downloads[\\/]+SSHDrop$/)
  })

  it('uses Downloads/SSHDrop on macOS', () => {
    expect(defaultInboxPath('darwin')).toMatch(/Downloads[\\/]+SSHDrop$/)
  })

  it('uses Downloads/SSHDrop on Linux', () => {
    expect(defaultInboxPath('linux')).toMatch(/Downloads[\\/]+SSHDrop$/)
  })
})

describe('toAppPlatform', () => {
  it('passes through known platforms', () => {
    expect(toAppPlatform('win32')).toBe('win32')
    expect(toAppPlatform('darwin')).toBe('darwin')
    expect(toAppPlatform('linux')).toBe('linux')
  })

  it('falls back to other for unrecognized platforms', () => {
    expect(toAppPlatform('freebsd')).toBe('other')
  })
})

describe('isSafeToAutoOpen', () => {
  it('refuses to auto-open executables', () => {
    expect(isSafeToAutoOpen('C:/Users/x/Downloads/SSHDrop/installer.exe')).toBe(false)
    expect(isSafeToAutoOpen('/home/x/Downloads/SSHDrop/setup.sh')).toBe(false)
    expect(isSafeToAutoOpen('/home/x/Downloads/SSHDrop/app.AppImage')).toBe(false)
  })

  it('allows ordinary document/model files', () => {
    expect(isSafeToAutoOpen('chair-v4.3mf')).toBe(true)
    expect(isSafeToAutoOpen('part.stl')).toBe(true)
    expect(isSafeToAutoOpen('archive.zip')).toBe(true)
  })
})
