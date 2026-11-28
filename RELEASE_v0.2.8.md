# v0.2.8 Release Notes

## Changes

### Fixed: Obsidian community review warnings

The community plugin review flagged three classes of issues in the source. This
release fixes all three and wires the matching lint rules into the repository so
they cannot come back unnoticed.

1. **Popout window compatibility (`prefer-window-timers`).** The plugin-reload
   endpoint used bare `setTimeout()` calls; they now go through
   `window.setTimeout()` so the timers follow the active window.
2. **Obsidian DOM helpers (`prefer-create-el`).** The render container and two
   settings-tab wrappers were built with native DOM calls. They now use
   `createDiv()`. That helper already appends the element, so the explicit
   `appendChild()` for the render container is gone. Note that `Document` has no
   `createDiv()` — the render container is created from `activeDocument.body`,
   which is an `HTMLElement`.
3. **Console noise.** The debug logger used `console.log()`; it now uses
   `console.debug()`. It stays gated behind the existing `debugLogEnabled`
   setting (off by default), which is what the guideline asks for.

### Tooling: the review rules now run locally

`eslint.config.mjs` enables `obsidianmd/prefer-create-el`,
`obsidianmd/prefer-window-timers` and `no-console` (allowing `debug`, `warn` and
`error`). `eslint-plugin-obsidianmd` is upgraded from `0.3.0` to `0.6.0` because
`0.3.0` ships the `preferCreateEl` rule file but never registers the rule, so the
config could not reference it.

The Jest setup now shims Obsidian's `createEl` / `createDiv` / `createSpan` on
`HTMLElement.prototype` — including the auto-append behaviour production code
relies on — so the existing render tests exercise the same DOM path as the app.

No change to the plugin's API or to rendering output; the fixes are
compatibility and quality only. `typecheck`, `lint`, the existing test suite and
the production build all pass.

## Commits
- 0624330 fix: address Obsidian community review warnings (window timers, createEl helpers, console)
