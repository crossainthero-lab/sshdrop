import type { SshdropApi } from './index'

declare global {
  interface Window {
    /**
     * The ONLY bridge into the main process available to renderer code.
     * Defined by `src/preload/index.ts` and typed by the shared IPC
     * contract in `src/shared/ipc-contract.ts`. Do not add anything to
     * `window` outside of this preload script.
     */
    sshdrop: SshdropApi
  }
}
