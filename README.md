# Context Prompt Enhancer for DeepSeek Harness

[![npm](https://img.shields.io/npm/v/dsh-context-prompt-enhancer.svg)](https://www.npmjs.com/package/dsh-context-prompt-enhancer)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Understand first. Rewrite second. Never edit the draft until you approve.**

A community plugin for DeepSeek Harness (DSH) that turns a rough composer draft into a clearer prompt using the conversation context you already have. It is deliberately conservative: if the draft is already clear it keeps it, if key intent is missing it asks one focused question, and it never sends a message on your behalf.

English | [简体中文](README.zh.md)

## Why this one

- **Context, not guesswork.** It distinguishes visible user messages from assistant suggestions and tool errors, and never reads hidden system prompts or reasoning. An existing session uses only its own earlier visible history; a new session may search same-workspace history.
- **Three honest outcomes.** `rewrite`, `keep`, or `clarify`. It will not pad an already clear prompt, invent a tech stack, or answer your request instead of improving it.
- **Structured drafts survive.** Reference chips, quoted blocks, leading command chips and attachments are protected with validated placeholders and restored into the native `DraftSnapshot` instead of being flattened to plain text.
- **Preview is the default.** You see what it understood, an editable enhanced prompt, what it changed and its assumptions before applying. Direct replacement is opt-in in settings and still keeps Restore original.
- **Safe state machine.** Real request cancellation, no draft changes on failure, stale responses cannot overwrite newer input, and manual edits invalidate Restore original.
- **Native DSH design.** Its settings page is contributed through DSH's own settings system and follows the active theme, language and component conventions. The composer carries only the sparkle action.

## Install

Requires DeepSeek Harness `0.3.0-rc.5` or a compatible `0.3.x` release and a configured model provider in DSH.

From the DSH CLI:

```sh
dsh plugin --profile <your-profile> add dsh-context-prompt-enhancer
```

Or install the npm package through **Plugins → Add plugin** in the desktop app. Restart DSH if your profile does not pick up the bundle automatically.

The package has no runtime dependencies, no build step, and does not require a separate API key: it uses DSH's own model providers and the model currently selected for the session.

## Use

1. Write your draft in the composer and click the sparkle button next to the model selector.
2. If the intent is unclear, answer the single clarifying question. Try a typed answer or one of the suggested choices. The draft stays untouched while waiting.
3. Review **What I understood**, the editable preview (read-only when structured content must be preserved), and the collapsible **Context used**, **Notable changes**, and **Assumptions to review** sections.
4. Click **Apply to draft**. Apply is disabled if the draft or attachments changed in the meantime.
5. After applying, use **Restore original** for as long as you have not edited the result. Editing the draft manually retires that backup.
6. Click the spinner/cancel action while loading to abort the request. Errors and timeouts leave the draft unchanged.

## Settings

Open the plugin's own page at **Plugins → Context prompt enhancer → Configure**, or choose **Context prompt enhancer** in DSH Settings. The same page is available in both places.

- **Application mode:** *Preview, then apply* (default) or *Replace the draft directly*. Direct mode still validates the result and keeps Restore original.
- **Model:** *Follow the current session model* (default) or a dedicated provider/model/reasoning effort from DSH's model catalogue. Selecting a dedicated model does not change the session model.
- Preferences are stored per browser in `localStorage` under `dsh.prompt-enhancer.preferences.v1`, so existing preferences survive upgrades and renames.

## Context, privacy, and limitations

- **Existing session:** the plugin uses visible user messages before the current draft, plus assistant final text and error tool results as supporting evidence, under a bounded budget.
- **New session:** if there are no earlier human messages, it searches earlier sessions in the same workspace `cwd` through DSH's session-query service and supplements with recent same-workspace sessions. Hidden prompts and reasoning are never sent as history.
- **Attachments:** readable UTF-8 text/code files contribute bounded excerpts. Attached images are sent only when the chosen model declares image input; otherwise the model receives metadata and is told the pixels are unavailable. Binary/Office files without extracted text remain metadata only.
- **Data sent:** the draft, selected visible context, readable attachment content, and supported images go to the configured model through DSH's LLM service. The plugin adds no logs or disk copies of content. Suggestions and backups live in memory and are discarded on close, cancel, session disposal, reload, or unload.
- **Probabilistic boundary:** model rewrites are validated for structure and safety, not formally proven semantically equivalent. Preview review is intentional. The plugin never submits or executes the prompt.

## Compatibility

- Built and verified on DSH `0.3.0-rc.5`; package manifest declares `engines.dsh: ^0.3.0-rc.5`.
- Host + Web Client bundle. Host endpoints are authenticated same-origin routes registered through `ctx.webServer`; no unauthenticated API is exposed.
- Client slots: `conversation.input.right`, `conversation.input.dock` for the composer action and suggestion card; `settings.section` and `settings.section.icon` for the plugin-owned settings page.
- Locales: English and Simplified Chinese. The page and composer UI support DSH light and dark themes.

## Development

No install or build is needed for the plugin itself. Run the test suites directly with Node:

```sh
node test/core.test.mjs
node test/engine.test.mjs
node test/client.test.mjs
```

The core suite covers snapshot normalization, structured tokenization/reconstruction and result validation; the engine suite covers context selection, model configuration, repair/retry, images and cancellation; the client suite loads the browser bundle in a VM and exercises preview/apply/restore, direct mode, clarification, stale responses, cancellation, attachments and settings contributions.

## License

[MIT](LICENSE) © 2026 Sakura Neko

This is an independent community plugin, not an official DeepSeek product.
