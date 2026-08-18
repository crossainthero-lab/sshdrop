# resources/

Place packaging assets here for a future task, e.g.:

- `icon.png` (512x512 or larger) - used to derive Linux/other icons
- `icon.ico` - Windows icon
- `icon.icns` - macOS icon
- `entitlements.mac.plist` - macOS entitlements, if needed later

None of these existed in the original `crossainthero-lab/sshdrop` repository
(it had no icon/branding assets), so nothing was migrated here. Electron
Builder (`electron-builder.yml`) will fall back to its own default icon
until real branding assets are added.
