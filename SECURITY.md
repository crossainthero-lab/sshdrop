# Security

SSHDrop moves files over SFTP-over-SSH between computers you control. It
relies on the [`ssh2`](https://github.com/mscdex/ssh2) library for all
SSH/SFTP protocol handling and cryptography — SSHDrop does not implement any
SSH cryptography itself.

Do not report security issues in public issues. Send a private advisory
through GitHub Security Advisories for this repository.

## Electron process model

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` on the
  renderer's `BrowserWindow`.
- The renderer never has direct access to Node.js or Electron APIs. The only
  bridge is `window.sshdrop`, implemented in `src/preload/index.ts` from the
  typed contract in `src/shared/ipc-contract.ts`. There is no generic
  "invoke any channel" or "run this shell command" escape hatch exposed to
  the renderer.
- The main process treats every IPC payload from the renderer as untrusted
  input (e.g. device IDs are looked up server-side rather than trusted to
  build paths or shell commands).
- New/external navigation and window-opening is blocked in the main window;
  external links open in the OS browser instead.

## Credentials

- SSHDrop prefers the SSH agent or a private key over password auth.
- Plaintext passwords and passphrases are never written to disk.
- When a secret genuinely needs to persist (e.g. an encrypted private key's
  passphrase), it is encrypted with Electron's `safeStorage` (OS
  keychain/DPAPI/libsecret-backed) before being written to disk — see
  `src/main/services/credential-store/`. If OS-backed encryption is
  unavailable, SSHDrop refuses to store the secret rather than falling back
  to plaintext.

## Host-key verification

SSH host-key verification must never be silently bypassed. Unknown or
changed host keys must be surfaced to the user for an explicit decision
before a connection proceeds (see `HostKeyPrompt`/`HostKeyDecision` in
`src/shared/types.ts`). This flow is not implemented yet in the current
scaffold — the `ssh-connection` service is a stub — but no code path may add
an "accept all host keys" or `StrictHostKeyChecking=no`-equivalent shortcut.

## File safety

- Incoming transfers are written to a `*.sshdrop-partial` file and only
  renamed into place after the expected size (and optionally SHA-256, via
  `src/main/services/integrity/`) has been verified.
- Existing destination files are never silently overwritten; a conflict
  decision (Replace / Keep both / Skip) is required.
- Received files are never automatically executed or opened, even when
  "open folder after receive" is enabled — see `isSafeToAutoOpen` in
  `src/main/services/platform-integration/`.

## Legacy CLI

The original Go terminal implementation in `legacy-cli/` followed the same
principles (SSH `known_hosts` verification, no plaintext password storage,
partial-file + atomic rename). It is kept for reference; see
`legacy-cli/SECURITY.md`-equivalent notes in its own README.
