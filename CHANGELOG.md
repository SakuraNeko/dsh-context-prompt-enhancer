# Changelog

## 1.1.0 — 2026-12-27

- Updated compatibility to DeepSeek Harness `0.4.0-rc.1`; `engines.dsh` is now `^0.4.0-rc.1`.
- Verified the Host and Client integration against the 0.4 runtime change set: web routes, LLM calls, model catalogue, session history, composer slots and the plugin-owned settings page.
- Updated English and Chinese documentation and plugin metadata for the new DSH release line.

## 1.0.1 — 2026-12-24

- Fixed the browser bundle identifier to match the published package name so DSH registers the client slots after installation from npm.
- Added a regression check that the client module id equals `package.json`'s `name`.

## 1.0.0 — 2026-12-24

First public release as `dsh-context-prompt-enhancer`.

- Adds a context-aware prompt enhancement action to the DSH composer.
- Uses visible prior conversation for existing sessions and same-workspace history only for new sessions.
- Supports three explicit model outcomes: rewrite, keep, or one focused clarification question.
- Shows a reviewable preview by default; optional direct replacement still keeps Restore original.
- Protects reference chips, quoted selections, command chips and attachments through structured draft snapshots.
- Guards against stale responses, draft changes, attachment changes, and manual edits after applying.
- Provides real cancellation, one bounded repair retry for invalid model output, and draft-safe errors.
- Adds a plugin-owned settings page in DSH Settings and the Plugins page, with light/dark and English/Chinese support.
- First published to npm and GitHub by Sakura Neko.
