/**
 * SFTP service - remote directory listing, mkdir/rename/delete, and the
 * streaming file read/write handles used by transfer-worker.
 *
 * STATUS: interface + not-yet-implemented stub. Follow-up task should wrap
 * `ssh2`'s `SFTPWrapper` (via `Client.sftp()` from ssh-connection) with:
 *   - `readdir` -> `RemoteEntry[]` mapping (shared/types.ts)
 *   - `createReadStream` / `createWriteStream` for large-file streaming
 *     (never buffer a whole file into memory - see transfer-worker)
 *   - mkdir/rename/unlink/rmdir wrappers with typed errors
 *
 * Do not implement SSH/SFTP protocol details by hand - use `ssh2`.
 */
import type { RemoteEntry } from '../../../shared/types'

export interface SftpService {
  list(deviceId: string, path: string): Promise<RemoteEntry[]>
  mkdir(deviceId: string, path: string): Promise<void>
  rename(deviceId: string, fromPath: string, toPath: string): Promise<void>
  remove(deviceId: string, path: string, recursive: boolean): Promise<void>
}

export class NotImplementedSftpService implements SftpService {
  list(_deviceId: string, _path: string): Promise<RemoteEntry[]> {
    return Promise.reject(new Error('SFTP service is not implemented yet (see sftp/index.ts)'))
  }

  mkdir(_deviceId: string, _path: string): Promise<void> {
    return Promise.reject(new Error('SFTP service is not implemented yet (see sftp/index.ts)'))
  }

  rename(_deviceId: string, _fromPath: string, _toPath: string): Promise<void> {
    return Promise.reject(new Error('SFTP service is not implemented yet (see sftp/index.ts)'))
  }

  remove(_deviceId: string, _path: string, _recursive: boolean): Promise<void> {
    return Promise.reject(new Error('SFTP service is not implemented yet (see sftp/index.ts)'))
  }
}
