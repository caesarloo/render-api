# v0.2.5 Release Notes

## Changes

### Review compliance fix
- Remove `document` fallback in `detectLanguage()` to eliminate `obsidianmd/no-document` warning from community review

### UI polish
- Remove "Clear" button from API Key setting (user can clear the input field manually)
- Split API Key setting into two rows with descriptions:
  - Row 1: **API Key** + text input — "Leave empty for no auth"
  - Row 2: **Auto Generate Key** + "Generate" button — "Generate a random 64-character hex key and fill it in"

### i18n
- Add `setting.apiKey.autoGenerate` label key
- Add `setting.apiKey.generate.desc` description key

## Commits
- `56c62c0` Fix: remove document fallback in detectLanguage for review compliance
- `c181499` Remove "Clear" button from API Key setting in settings page
- `b192d43` Split API Key into two rows with descriptions
