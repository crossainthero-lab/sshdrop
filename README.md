# SSHDrop

SSHDrop is an AirDrop-style file-transfer app for your own computers, over
plain SSH/SFTP. Add a device once (host, port, username, SSH key/agent), and
after that, sending a file is a drag-and-drop onto a device card — no `scp`
or `sftp` commands required.

This is the primary SSHDrop application: a cross-platform Electron + React +
TypeScript desktop app for **Windows, macOS, and Linux**.

> The project's original implementation was a Go terminal (TUI) app. It has
> been preserved at [`legacy-cli/`](legacy-cli/) for reference and still
> builds/tests in CI, but it is no longer the primary way to use SSHDrop.

## Status

This is an early scaffold. The window launches, device profiles can be
persisted locally, and the typed IPC contract between the renderer and main
process is in place — but SSH connection handling, SFTP browsing, and the
transfer worker that actually moves bytes are not implemented yet (see
"Architecture" below for what exists vs. what's stubbed).

## Why SSH?

The target computer only needs a normal SSH server (OpenSSH on
Windows/macOS/Linux). SSHDrop does not invent its own network protocol or
implement any cryptography — all SSH/SFTP work goes through the
battle-tested [`ssh2`](https://github.com/mscdex/ssh2) library.

## Getting started (development)

Requires Node.js 20+.

```bash
npm install
npm run dev
```

Other useful scripts:

```bash
npm run typecheck   # TypeScript, main + preload + renderer
npm run lint        # ESLint
npm run test         # Vitest unit tests
npm run build        # typecheck + electron-vite build
npm run build:win    # package a Windows installer (after build)
npm run build:mac    # package a macOS app (after build)
npm run build:linux  # package an AppImage/.deb (after build)
```

## Architecture

```
src/
  main/                    Electron main process (Node.js, full OS access)
    index.ts                App entry point, BrowserWindow creation, security setup
    ipc/register.ts          Registers ipcMain.handle for every channel in the shared IPC contract
    services/
      device-store/          Saved device profile persistence (implemented)
      credential-store/      OS-backed secret storage via Electron safeStorage (implemented)
      platform-integration/  Per-OS paths (Downloads/SSHDrop inbox), safe-open rules (implemented)
      integrity/              Streaming SHA-256 file hashing (implemented)
      transfer-queue/         In-memory transfer state machine, conflict policy (implemented)
      ssh-connection/         ssh2 Client wrapper, host-key verification (interface + stub)
      sftp/                   Remote directory listing / streaming I/O (interface + stub)
      transfer-worker/        Executes queued transfers by streaming bytes (interface + stub)
      receiver/               SSHDrop Inbox watcher + notifications (interface + stub)
  preload/                  Typed contextBridge - the ONLY surface the renderer can reach
  renderer/                 React + TypeScript UI (device cards, drop targets, transfer list)
  shared/
    types.ts                 Domain model types (Device, TransferItem, RemoteEntry, ...)
    ipc-contract.ts           Typed request/response map for every renderer -> main channel
    ipc-events.ts             Typed payload map for every main -> renderer push channel
legacy-cli/                 Original Go terminal SSHDrop implementation (reference only)
```

**Security baseline:** `contextIsolation: true`, `nodeIntegration: false`,
`sandbox: true`. The renderer never touches Node.js or Electron APIs
directly — it only calls `window.sshdrop.*`, a narrow typed bridge defined
in `src/preload/index.ts` from the shared contract in `src/shared/`. See
[SECURITY.md](SECURITY.md).

### What's implemented vs. stubbed right now

| Area | Status |
| --- | --- |
| Electron app shell, window, IPC plumbing | Implemented |
| Device profile persistence (add/edit/delete/list) | Implemented |
| Credential storage (OS-backed, via `safeStorage`) | Implemented |
| Transfer queue state machine (queued/transferring/.../retry/cancel) | Implemented |
| Conflict policy (replace / keep both / skip) | Implemented |
| Streaming SHA-256 integrity hashing | Implemented |
| React UI skeleton (device cards, recent transfers) | Implemented |
| SSH connection service (ssh2, host-key verification) | Stubbed — throws "not implemented" |
| SFTP browsing/streaming | Stubbed — throws "not implemented" |
| Transfer worker (actually moving bytes) | Stubbed — throws "not implemented" |
| Receiver / inbox watcher / notifications wiring | Stubbed |
| Drag-and-drop onto device cards | Not yet implemented |
| Remote file browser UI | Not yet implemented |
| Packaging icons / code signing | Not started (see `resources/README.md`) |

## Installation

Not yet released. Once packaging is set up, installers will be published as
GitHub Release assets on this repository — see the Releases page.

## Security

See [SECURITY.md](SECURITY.md).

## Contributing

Security-sensitive changes must preserve host-key verification and must
never persist secrets in plaintext. Run `npm run typecheck`, `npm run lint`,
and `npm test` before submitting changes.
