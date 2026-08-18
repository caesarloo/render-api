# v0.2.6 Release Notes

## Changes

### Fix: render hangs when Obsidian window is minimized / in background

`waitForPostProcessors()` previously awaited `window.requestAnimationFrame` directly.
Obsidian runs inside Electron — when the window is minimized or fully occluded,
Chromium pauses frame production, so rAF callbacks never fire and the render
promise hangs forever (clients observe a timeout on `render_file`,
`render_markdown`, and `dataviewjs`).

Each rAF wait is now raced against a 250ms fallback timer
(`nextRenderFrameOrTimeout()`). Foreground behaviour is unchanged (rAF wins
within ~16ms); background renders complete in a few seconds instead of hanging.

### New: `warning` field on render results

When the window was in the background and content could not be fully rendered
(e.g. Tasks query blocks stayed empty), the response now carries a separate
`warning` field (Chinese + English) explaining that activating the Obsidian
window and retrying yields complete results. The rendered `text`/`html` stays
clean — the warning is meta information, never mixed into the content.

### Fix: plugin reload leaves stale server behind (EADDRINUSE)

`/reload?pluginId=render-api` appeared to succeed but never actually reloaded:
lingering keep-alive / SSE connections kept the old HTTP server and its port
alive, so the reloaded instance failed with `EADDRINUSE` and the stale server
kept serving old code (observed as an unchanging `version` in `/health`).

- `ApiServer.stop()` now force-closes lingering connections via
  `closeAllConnections()` after a 300ms grace period, with a 3s hard timeout —
  the port is always released
- `handleReload` waits 800ms after disable before enabling, so the reloaded
  instance finds the port free

Reloading the plugin now works: the service briefly goes down (old server
closed) and comes back up (new instance) instead of silently keeping the old
code.

## Commits
- (pending) fix: race rAF against fallback timeout in waitForPostProcessors
- (pending) feat: warning field for incomplete background renders
- (pending) fix: release HTTP port on plugin reload (closeAllConnections)
