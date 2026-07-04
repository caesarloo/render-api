# Render API v0.2.3

## What's Changed

### Settings Page Redesign
- Settings reorganized into functional groups: **Language → Server → Rendering → MCP → Debug → Available Tools**
- **Available Tools** list is now dynamic — reload_plugin and settings entries appear/disappear based on their debug toggles
- Default values shown inline when a setting differs from default (e.g. `(默认: 27123)`)
- Removed dead settings: `enableDataview`, `enableMarkdownRender`, `corsOrigin`

### Security Toggles
- **New `enableSettingsEndpoint` setting** (default: off) — controls the `POST /settings` REST endpoint. When disabled, returns 403.
- **`enableMcpReloadPlugin`** now gates **both** the MCP `reload_plugin` tool (hidden from `tools/list`) and the REST `/reload` endpoint (returns 403).
- Both toggles can only be re-enabled from the Obsidian settings UI — remote bypass is blocked.

### Stdio Mode Auth
- `mcp-server.js` now reads `RENDER_API_KEY` from the environment and includes it as `X-API-Key` on every HTTP request.
- Settings page auto-generates `env.RENDER_API_KEY` in the stdio config snippet.

### Bug Fixes
- **`adapter.basePath` crash**: Obsidian's `.basePath` getter calls `getFullPath(undefined)` internally → `path.join(undefined)` throws. Replaced `adapter.basePath` with `adapter.getBasePath?.()` throughout.
- **`inlineImages` adapter fallback**: `adapter.readBinary(filePath)` with vault-relative paths caused `path` module errors. Removed the broken fallback — files not found via vault API are now skipped cleanly.
- **Obsidian console `ERR_FILE_NOT_FOUND`**: `preprocessWikiEmbeds` now generates `file:///` absolute paths instead of `app://` URLs where possible, reducing console noise.

### i18n
- Full Chinese translations for all new settings (reload_plugin, settings endpoint, tool descriptions).
- Setting descriptions use "跟随Obsidian"/"Follow Obsidian" for language default hint.

## Files

- `main.js` — plugin code (includes embedded MCP server)
- `manifest.json` — plugin metadata
- `styles.css` — plugin styles
