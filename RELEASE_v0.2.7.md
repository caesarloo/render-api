# v0.2.7 Release Notes

## Changes

### Fix: release metadata was out of sync (README stable version, versions.json)

The 0.2.6 release shipped the code fixes but not the version declarations around
them: `README.md` still announced `0.2.5` in the English section and `0.1.16` in
the Chinese section, and `versions.json` had no entries for `0.2.0` and
`0.2.2`–`0.2.6`. The community plugin page therefore showed a stale "current
stable version", and Obsidian's per-release `minAppVersion` lookup had gaps.

This release carries the documentation fix through a proper tagged release so
that every version declaration in the repository agrees with `manifest.json`:

- `README.md`: both "Current stable version" / "当前稳定版本" declarations now
  point at `0.2.7` (the fix for `0.2.6` landed in `699b7b6` on `main`)
- `versions.json`: entries added for `0.2.0` and `0.2.2`–`0.2.7`, all mapped to
  `minAppVersion` `1.7.2`
- `package.json` / `manifest.json`: bumped to `0.2.7`

**No functional or behavioral change.** `dist/main.js` is built from the same
source as `0.2.6`; the only source edits are documentation and version
declarations. If you already run `0.2.6` there is no runtime reason to update,
though staying on the latest published version keeps the plugin page and
Obsidian's update check consistent.

## Commits
- 699b7b6 docs: sync README stable version and versions.json to 0.2.6 (add 0.2.0–0.2.6 mappings)
- f8bb5f8 release: bump version to 0.2.7 (version-face sync: README and versions.json to 0.2.7) with RELEASE notes
