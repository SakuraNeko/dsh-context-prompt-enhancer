/* Context Prompt Enhancer client bundle for DeepSeek Harness (installed package). */
window.__ModuleLoader__.load({
  id: 'dsh-context-prompt-enhancer',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } = React

    const NS = 'prompt-enhancer'
const API_ENHANCE = '/api/prompt-enhancer/enhance'
const API_OPTIONS = '/api/prompt-enhancer/options'
const PREFS_KEY = 'dsh.prompt-enhancer.preferences.v1'
    const MAX_IMAGE_BYTES = 8 * 1024 * 1024
    const MAX_TEXT_FILE_CHARS = 8000
    const TEXT_EXTENSIONS = /\.(?:txt|md|markdown|json|jsonc|js|jsx|ts|tsx|mjs|cjs|css|scss|less|html|htm|xml|yaml|yml|toml|ini|cfg|conf|env|csv|tsv|log|sh|bash|zsh|ps1|bat|cmd|py|rb|php|java|kt|kts|c|cc|cpp|h|hpp|cs|go|rs|swift|sql|graphql|gql|vue|svelte|astro|dockerfile|gitignore)$/iu

    const zh = {
      'action.enhance': '增强提示词',
      'action.cancel': '取消增强',
      'action.pending': '查看当前增强建议',
      'action.applied': '已应用增强，可恢复原文或手动编辑',
      'panel.title': '增强建议',
      'panel.loading': '正在结合对话上下文判断你的真实需求…',
      'panel.loadingHint': '只会改写草稿，不会替你发送或执行。',
      'panel.cancel': '取消',
      'panel.close': '关闭',
      'panel.understanding': '我理解的目标',
      'panel.preview': '增强后的提示词',
      'panel.previewHint': '可以直接修改增强结果；应用前会再次确认草稿没有变化。',
      'panel.protectedReadOnly': '含结构化内容时预览为只读：引用、引用块和命令芯片已原样保留，应用后可在输入框继续编辑。',
      'panel.noChange': '当前草稿已经清晰，不需要为了“增强”而扩写。',
      'panel.contextNotes': '参考依据',
      'panel.changes': '主要改动',
      'panel.assumptions': '需要留意的假设',
      'panel.apply': '应用到草稿',
      'panel.discard': '放弃',
      'panel.retry': '重试',
      'panel.draftChanged': '草稿或附件在等待期间发生了变化，已停止覆盖。你可以关闭建议后重新增强。',
      'panel.applied': '已应用到草稿',
      'panel.restore': '恢复原文',
      'panel.restored': '已恢复原文',
      'panel.autoApplied': '已按设置直接应用到草稿。',
      'panel.scope.current': '参考了本会话前 {count} 条可见消息',
      'panel.scope.workspace': '新会话：检索了同工作区的 {count} 段历史',
      'panel.scope.none': '仅基于当前输入（没有找到可直接参考的前文）',
      'panel.scope.textFiles': '，读取了 {count} 个文件文本',
      'panel.scope.images': '，发送了 {count} 张图片供模型查看',
      'panel.scope.metadataOnly': '，另有 {count} 个附件只提供了名称等元数据',
      'panel.scope.attachments': '，涉及 {count} 个附件',
      'a11y.previewReady': '增强建议已就绪，请审阅。',
      'a11y.applied': '增强已应用到草稿，可以继续编辑或恢复原文。',
      'clarify.title': '需要先确认一点',
      'clarify.answerLabel': '你的回答',
      'clarify.placeholder': '补充关键信息后继续增强…',
      'clarify.submit': '继续增强',
      'settings.pageIntro': '控制增强结果如何写回草稿，以及使用哪个模型。',
      'settings.title': '上下文提示词增强',
      'settings.applyMode': '应用方式',
      'settings.preview': '预览确认后应用',
      'settings.previewHint': '推荐。先查看理解、改动与假设，再决定是否替换草稿。',
      'settings.direct': '直接替换草稿',
      'settings.directHint': '保留下方的恢复原文与手动编辑失效保护，但不会先展示预览。',
      'settings.model': '增强所用模型',
      'settings.followSession': '沿用当前会话模型',
      'settings.followSessionHint': '每次请求使用该会话当前选中的模型，不改变会话模型。',
      'settings.dedicated': '使用专用模型',
      'settings.dedicatedHint': '适合希望增强固定使用更轻量或更高质量模型的场景。',
      'settings.provider': '服务商',
      'settings.modelName': '模型',
      'settings.effort': '推理强度',
      'settings.effortDefault': '模型默认',
      'settings.manualProvider': '服务商标识（例如 opencode-go）',
      'settings.manualModel': '模型标识',
      'settings.noCatalog': '暂时无法读取模型目录，可手动填写服务商和模型标识；也可以继续沿用当前会话模型。',
      'settings.save': '保存设置',
      'settings.cancel': '取消',
      'settings.loadingOptions': '正在读取可用模型与默认设置…',
      'settings.privacy': '增强时会把你当前会话的可见对话（新会话时为同工作区的相关历史）、草稿、可读取的附件文本，以及你附加且所选模型支持查看的图片发送给所选模型。内容不会由插件额外写入日志或磁盘。',
      'settings.saved': '设置已保存',
      'error.generic': '增强失败，原草稿没有改动。',
      'error.timeout': '增强请求超时，原草稿没有改动。可以重试。',
      'error.invalidOutput': '模型返回的结果不符合安全格式，已放弃写入，原草稿没有改动。',
      'error.modelUnavailable': '所选模型不可用。请在增强设置中检查模型选择。',
      'error.sessionUnavailable': '当前会话暂时不可用，原草稿没有改动。',
      'error.llm': '模型调用失败，原草稿没有改动。',
      'error.empty': '请先输入要增强的提示词。',
      'error.draftChanged': '当前草稿已变化，请重新确认后再应用。',
      'error.blocked': '当前输入框正在提交或处理命令，暂时不能增强。',
      'error.tooLong': '草稿过长，无法在一次增强中安全处理。',
      'error.attachmentRead': '附件读取失败，但草稿没有被修改。',
      'error.configUnavailable': '当前运行环境没有可用的模型配置服务。',
    }
    const en = {
      'action.enhance': 'Enhance prompt',
      'action.cancel': 'Cancel enhancement',
      'action.pending': 'View current enhancement suggestion',
      'action.applied': 'Enhancement applied; restore or edit manually',
      'panel.title': 'Enhancement suggestion',
      'panel.loading': 'Reading the conversation context to understand what you really need…',
      'panel.loadingHint': 'Only the draft is rewritten; nothing is sent or executed for you.',
      'panel.cancel': 'Cancel',
      'panel.close': 'Close',
      'panel.understanding': 'What I understood',
      'panel.preview': 'Enhanced prompt',
      'panel.previewHint': 'You can edit the result before applying. The current draft is checked again before any replacement.',
      'panel.protectedReadOnly': 'This preview is read-only because the draft has structured content. References, quotes, and command chips are preserved exactly; you can edit the applied draft in the composer.',
      'panel.noChange': 'The draft is already clear. There is no need to expand it just to “enhance” it.',
      'panel.contextNotes': 'Context used',
      'panel.changes': 'Notable changes',
      'panel.assumptions': 'Assumptions to review',
      'panel.apply': 'Apply to draft',
      'panel.discard': 'Discard',
      'panel.retry': 'Retry',
      'panel.draftChanged': 'The draft or its attachments changed while this suggestion was open, so it will not overwrite it. Close this suggestion and try again.',
      'panel.applied': 'Applied to draft',
      'panel.restore': 'Restore original',
      'panel.restored': 'Original restored',
      'panel.autoApplied': 'Applied directly according to your settings.',
      'panel.scope.current': 'Used {count} visible messages from this session',
      'panel.scope.workspace': 'New session: searched {count} matching history sections in this workspace',
      'panel.scope.none': 'Based only on the current input; no directly relevant earlier context found',
      'panel.scope.textFiles': ', read {count} file text excerpt(s)',
      'panel.scope.images': ', sent {count} image(s) for the model to inspect',
      'panel.scope.metadataOnly': ', used metadata only for {count} other attachment(s)',
      'panel.scope.attachments': ', involving {count} attachment(s)',
      'a11y.previewReady': 'Enhancement suggestion is ready to review.',
      'a11y.applied': 'Enhancement applied to the draft. You can edit it or restore the original.',
      'clarify.title': 'One thing to confirm first',
      'clarify.answerLabel': 'Your answer',
      'clarify.placeholder': 'Add the key detail, then continue…',
      'clarify.submit': 'Continue enhancement',
      'settings.pageIntro': 'Choose how an enhanced result is written back, and which model produces it.',
      'settings.title': 'Context prompt enhancer',
      'settings.applyMode': 'Application mode',
      'settings.preview': 'Preview, then apply',
      'settings.previewHint': 'Recommended. Review the understanding, changes, and assumptions before replacing the draft.',
      'settings.direct': 'Replace the draft directly',
      'settings.directHint': 'Keeps restore-original and invalidates restore after manual edits, but skips the preview first.',
      'settings.model': 'Model used for enhancement',
      'settings.followSession': 'Follow the current session model',
      'settings.followSessionHint': 'Each request uses the model currently selected in this session without changing that selection.',
      'settings.dedicated': 'Use a dedicated model',
      'settings.dedicatedHint': 'Choose a fixed model for enhancement, such as a faster or stronger one.',
      'settings.provider': 'Provider',
      'settings.modelName': 'Model',
      'settings.effort': 'Reasoning effort',
      'settings.effortDefault': 'Model default',
      'settings.manualProvider': 'Provider ID (for example opencode-go)',
      'settings.manualModel': 'Model ID',
      'settings.noCatalog': 'The model catalog could not be loaded. Enter the provider and model IDs manually, or keep following the current session model.',
      'settings.save': 'Save settings',
      'settings.cancel': 'Cancel',
      'settings.loadingOptions': 'Reading the available models and default settings…',
      'settings.privacy': 'Enhancement sends this session’s visible conversation (or relevant same-workspace history for a new session), the draft, readable attachment text, and any attached images the selected model supports viewing to that model. The plugin does not add extra logs or copy the content to disk.',
      'settings.saved': 'Settings saved',
      'error.generic': 'Enhancement failed. The original draft is unchanged.',
      'error.timeout': 'The enhancement timed out. The draft is unchanged; you can retry.',
      'error.invalidOutput': 'The model did not return a safe, valid result, so nothing was applied.',
      'error.modelUnavailable': 'The selected model is unavailable. Check the model choice in enhancer settings.',
      'error.sessionUnavailable': 'The session is unavailable. The draft is unchanged.',
      'error.llm': 'The model request failed. The draft is unchanged.',
      'error.empty': 'Write a prompt before enhancing it.',
      'error.draftChanged': 'The draft changed. Review it again before applying.',
      'error.blocked': 'The composer is submitting or processing a command. Try again when it is idle.',
      'error.tooLong': 'The draft is too long to enhance safely in one request.',
      'error.attachmentRead': 'An attachment could not be read. The draft was not modified.',
      'error.configUnavailable': 'Model configuration is unavailable in this runtime.',
    }

    function fallbackT(key) {
      const lang = typeof navigator !== 'undefined' && typeof navigator.language === 'string' ? navigator.language : 'en'
      return (lang.toLowerCase().startsWith('zh') ? zh : en)[key] ?? key
    }

    function format(template, values) {
      let result = template
      for (const [key, value] of Object.entries(values)) result = result.split('{' + key + '}').join(String(value))
      return result
    }

    function readStoredPrefs() {
      try {
        if (typeof localStorage === 'undefined') return null
        const raw = localStorage.getItem(PREFS_KEY)
        if (raw === null) return null
        return normalizeStoredPrefs(JSON.parse(raw))
      } catch {
        return null
      }
    }

    function normalizeStoredPrefs(value) {
      if (value === null || typeof value !== 'object') return null
      const applyMode = value.applyMode === 'direct' ? 'direct' : 'preview'
      const followSessionModel = value.followSessionModel !== false
      let modelOverride = null
      if (value.modelOverride && typeof value.modelOverride === 'object'
        && typeof value.modelOverride.provider === 'string' && typeof value.modelOverride.model === 'string'
        && value.modelOverride.provider.trim() !== '' && value.modelOverride.model.trim() !== '') {
        modelOverride = { provider: value.modelOverride.provider.trim(), model: value.modelOverride.model.trim() }
        if (typeof value.modelOverride.reasoningEffort === 'string' && value.modelOverride.reasoningEffort.trim() !== '') {
          modelOverride.reasoningEffort = value.modelOverride.reasoningEffort.trim()
        }
      }
      return { applyMode, followSessionModel, modelOverride }
    }

    function makeGlobalPrefs() {
      let snapshot = {
        loaded: false,
        error: null,
        stored: readStoredPrefs(),
        serverDefaults: { applyMode: 'preview', followSessionModel: true, modelOverride: null },
        catalog: null,
      }
      const listeners = new Set()
      const emit = () => { for (const listener of listeners) listener() }
      return {
        getSnapshot: () => snapshot,
        subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener) },
        setServerOptions: (defaults, catalog) => {
          snapshot = {
            ...snapshot,
            loaded: true,
            error: null,
            serverDefaults: normalizeStoredPrefs(defaults) ?? snapshot.serverDefaults,
            catalog: catalog ?? null,
          }
          emit()
        },
        setLoadError: (error) => {
          snapshot = { ...snapshot, loaded: true, error: error instanceof Error ? error.message : String(error) }
          emit()
        },
        save: (next) => {
          const normalized = normalizeStoredPrefs(next)
          snapshot = { ...snapshot, stored: normalized }
          try {
            if (typeof localStorage !== 'undefined') localStorage.setItem(PREFS_KEY, JSON.stringify(normalized))
          } catch {
            // Preference persistence is best effort; the in-memory value still applies to this page.
          }
          emit()
        },
      }
    }

    function effectivePrefs(global) {
      const source = global.stored ?? global.serverDefaults
      return {
        applyMode: source.applyMode === 'direct' ? 'direct' : 'preview',
        followSessionModel: source.followSessionModel !== false,
        modelOverride: source.modelOverride ?? null,
      }
    }

    function cloneSnapshot(input) {
      if (typeof input === 'string') return { text: input, references: [], quotes: [] }
      if (!input || typeof input !== 'object') return { text: '', references: [], quotes: [] }
      const references = Array.isArray(input.references) ? input.references.map((reference) => ({
        source: reference.source,
        ref: reference.ref,
        offset: reference.offset,
        length: reference.length,
        label: reference.label,
        clipboardText: reference.clipboardText,
        ...(reference.appearance === undefined ? {} : { appearance: reference.appearance }),
        ...(reference.invalid === undefined ? {} : { invalid: reference.invalid }),
      })) : []
      const quotes = Array.isArray(input.quotes) ? input.quotes.map((quote) => ({
        offset: quote.offset,
        length: quote.length,
        text: quote.text,
        ...(quote.summary === undefined ? {} : { summary: { ...quote.summary } }),
      })) : []
      return {
        text: typeof input.text === 'string' ? input.text : '',
        references,
        quotes,
        ...(input.command && typeof input.command.token === 'string' ? { command: { token: input.command.token } } : {}),
      }
    }

    function clientDraftKey(input) {
      const snapshot = cloneSnapshot(input)
      return JSON.stringify({
        text: snapshot.text,
        references: snapshot.references.map((reference) => [
          reference.source, reference.ref, reference.offset, reference.length, reference.label,
          reference.clipboardText, reference.appearance ?? null, reference.invalid ?? null,
        ]),
        quotes: snapshot.quotes.map((quote) => [
          quote.offset, quote.length, quote.text, quote.summary?.label ?? null,
          quote.summary?.title ?? null, quote.summary?.detail ?? null, quote.summary?.body ?? null,
        ]),
        command: snapshot.command?.token ?? null,
      })
    }

    function clientDraftSignature(input) {
      const snapshot = cloneSnapshot(input)
      return JSON.stringify({
        text: snapshot.text,
        references: snapshot.references.map((reference) => [
          reference.source, reference.ref, reference.offset, reference.length, reference.label,
          reference.clipboardText, reference.appearance ?? null, reference.invalid ?? null,
        ]),
        quotes: snapshot.quotes.map((quote) => [
          quote.offset, quote.length, quote.text, quote.summary?.label ?? null,
          quote.summary?.title ?? null, quote.summary?.detail ?? null, quote.summary?.body ?? null,
        ]),
      })
    }

    function normalizeClientSnapshot(input) {
      const snapshot = cloneSnapshot(input)
      if (snapshot.references.some((reference) => typeof reference.source !== 'string' || typeof reference.ref !== 'string'
        || typeof reference.clipboardText !== 'string' || typeof reference.label !== 'string'
        || !Number.isSafeInteger(reference.offset) || !Number.isSafeInteger(reference.length))) {
        throw new Error('Invalid reference snapshot')
      }
      return snapshot
    }

    function fallbackSnapshotFromInput(input) {
      if (!input) return { text: '', references: [], quotes: [] }
      const references = Array.isArray(input.occurrences) ? input.occurrences.map((occurrence) => ({
        source: occurrence.source,
        ref: occurrence.ref,
        offset: occurrence.offset,
        length: occurrence.length,
        label: occurrence.label,
        clipboardText: occurrence.clipboardText,
        ...(occurrence.appearance === undefined ? {} : { appearance: occurrence.appearance }),
        ...(occurrence.invalid === undefined ? {} : { invalid: occurrence.invalid }),
      })) : []
      return { text: typeof input.draft === 'string' ? input.draft : '', references, quotes: [] }
    }

    function readDraft(ctx, sessionId, input) {
      try {
        const actx = ctx.sessions?.scope?.(sessionId)
        const conversation = ctx.get?.('conversation') ?? ctx.conversation
        if (actx && conversation && conversation.input && typeof conversation.input.for === 'function') {
          const shell = conversation.input.for(actx)
          if (shell && shell.draftSnapshot) {
            const snapshot = normalizeClientSnapshot(shell.draftSnapshot)
            const projected = shell.state?.getSnapshot?.() ?? input
            const phase = projected?.phase ?? input?.phase ?? 'plain'
            const attachments = Array.isArray(projected?.attachmentIds) ? [...projected.attachmentIds] : []
            return {
              snapshot, key: clientDraftKey(snapshot), signature: clientDraftSignature(snapshot), phase, shell, attachments,
              attachmentKey: JSON.stringify(attachments),
            }
          }
        }
      } catch {
        // Fall through to the published InputState projection.
      }
      const snapshot = fallbackSnapshotFromInput(input)
      const attachments = Array.isArray(input?.attachmentIds) ? [...input.attachmentIds] : []
      return {
        snapshot,
        key: clientDraftKey(snapshot),
        signature: clientDraftSignature(snapshot),
        phase: input?.phase ?? 'plain',
        attachments,
        attachmentKey: JSON.stringify(attachments),
        shell: null,
      }
    }

    async function applySnapshot(ctx, sessionId, inputActions, snapshot) {
      try {
        const view = readDraft(ctx, sessionId, null)
        if (view.shell) {
          view.shell.setDraft(snapshot)
          return true
        }
      } catch {
        // Try the standard input action below.
      }
      if (inputActions && typeof inputActions.setDraft === 'function') {
        inputActions.setDraft(snapshot)
        return true
      }
      return false
    }

    function canApplyPhase(phase) {
      return phase === 'plain' || phase === 'claimed'
    }

    function fileLooksTextual(file) {
      if (!file) return false
      if (typeof file.type === 'string' && file.type.startsWith('text/')) return true
      if (/\.(?:[cm]?js|tsx?|jsonc?|md|ya?ml|toml|html?|css|scss|py|go|rs|java|cpp?|hpp?|sql|sh|ps1|csv|tsv)$/iu.test(file.name || '')) return true
      return TEXT_EXTENSIONS.test(file.name || '')
    }

    function readFileAsBase64(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onerror = () => reject(reader.error || new Error('file read failed'))
        reader.onload = () => {
          const value = typeof reader.result === 'string' ? reader.result : ''
          const comma = value.indexOf(',')
          resolve(comma >= 0 ? value.slice(comma + 1) : value)
        }
        reader.readAsDataURL(file)
      })
    }

    async function collectAttachments(ctx, sessionId, input, signal) {
      if (!input || !Array.isArray(input.attachmentIds) || input.attachmentIds.length === 0) return []
      let descriptors = []
      try {
        const conversation = ctx.get?.('conversation') ?? ctx.conversation
        if (conversation && typeof conversation.resolveDraftAttachments === 'function') {
          descriptors = conversation.resolveDraftAttachments(input.attachmentIds)
        }
      } catch {
        descriptors = []
      }
      const attachments = []
      let usedText = 0
      let usedImageBytes = 0
      for (const descriptor of descriptors) {
        if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError')
        const file = descriptor.file
        if (!file) continue
        const base = {
          kind: descriptor.kind === 'image' ? 'image' : 'file',
          name: typeof file.name === 'string' && file.name !== '' ? file.name : descriptor.kind,
          mediaType: typeof file.type === 'string' ? file.type : '',
          size: Number.isFinite(file.size) ? file.size : 0,
        }
        if (base.kind === 'file') {
          let textExcerpt = null
          let textTruncated = false
          const remaining = Math.max(0, 16000 - usedText)
          if (remaining > 0 && fileLooksTextual(file) && file.size > 0) {
            try {
              const slice = file.slice(0, Math.min(file.size, 48000))
              const text = await slice.text()
              textExcerpt = text.slice(0, Math.min(MAX_TEXT_FILE_CHARS, remaining))
              textTruncated = file.size > slice.size || text.length > textExcerpt.length || textExcerpt.length < text.length
              usedText += textExcerpt.length
            } catch {
              textExcerpt = null
            }
          }
          attachments.push({ ...base, ...(textExcerpt === null ? {} : { textExcerpt, textTruncated }) })
        } else {
          const allowedImage = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(base.mediaType)
          let data
          if (allowedImage && file.size > 0 && file.size <= MAX_IMAGE_BYTES && usedImageBytes + file.size <= MAX_IMAGE_BYTES) {
            try {
              data = await readFileAsBase64(file)
              usedImageBytes += file.size
            } catch {
              data = undefined
            }
          }
          attachments.push({ ...base, ...(data === undefined ? {} : { data }) })
        }
      }
      return attachments
    }

    async function apiJson(url, { method = 'GET', body, signal } = {}) {
      let response
      try {
        response = await fetch(url, {
          method,
          credentials: 'same-origin',
          headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
          body: body === undefined ? undefined : JSON.stringify(body),
          signal,
        })
      } catch (error) {
        if (error && error.name === 'AbortError') throw error
        const wrapped = new Error('The enhancer service is unavailable')
        wrapped.code = 'service_unavailable'
        throw wrapped
      }
      let data = null
      try { data = await response.json() } catch { data = null }
      if (!response.ok || (data && data.ok === false)) {
        const payload = data && data.error ? data.error : {}
        const error = new Error(payload.message || ('Request failed with HTTP ' + response.status))
        error.code = payload.code || (response.status === 401 ? 'unauthorized' : 'http_error')
        error.status = response.status
        throw error
      }
      if (data === null) {
        const error = new Error('The enhancer service returned an invalid response')
        error.code = 'invalid_response'
        throw error
      }
      return data
    }

    function errorKeyFor(error) {
      if (!error) return 'error.generic'
      if (error.code === 'llm_timeout' || error.code === 'timeout') return 'error.timeout'
      if (error.code === 'invalid_model_output') return 'error.invalidOutput'
      if (error.code === 'model_unavailable' || error.code === 'llm_unavailable') return 'error.modelUnavailable'
      if (error.code === 'session_unavailable') return 'error.sessionUnavailable'
      if (error.code === 'llm_error') return 'error.llm'
      if (error.code === 'empty_draft') return 'error.empty'
      if (error.code === 'draft_too_long') return 'error.tooLong'
      if (error.code === 'request_too_large') return 'error.tooLong'
      if (error.code === 'cancelled') return null
      return 'error.generic'
    }

    function Spinner({ size = 16 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true, className: 'dshpe-spin' },
        h('circle', { cx: 12, cy: 12, r: 9, fill: 'none', stroke: 'currentColor', strokeOpacity: 0.28, strokeWidth: 2.4 }),
        h('path', { d: 'M12 3a9 9 0 0 1 9 9', fill: 'none', stroke: 'currentColor', strokeWidth: 2.4, strokeLinecap: 'round' }))
    }

    function SparkleIcon({ size = 16 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M11 2.8c.6 4.1 2.1 5.6 6.2 6.2-4.1.6-5.6 2.1-6.2 6.2-.6-4.1-2.1-5.6-6.2-6.2 4.1-.6 5.6-2.1 6.2-6.2Z', fill: 'currentColor' }),
        h('path', { d: 'M18.3 13.7c.3 2.1 1.1 2.9 3.2 3.2-2.1.3-2.9 1.1-3.2 3.2-.3-2.1-1.1-2.9-3.2-3.2 2.1-.3 2.9-1.1 3.2-3.2Z', fill: 'currentColor' }),
        h('path', { d: 'M5.2 15.1c.2 1.3.7 1.8 2 2-1.3.2-1.8.7-2 2-.2-1.3-.7-1.8-2-2 1.3-.2 1.8-.7 2-2Z', fill: 'currentColor', opacity: 0.72 }))
    }

    function CloseIcon({ size = 16 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'm6.5 6.5 11 11m0-11-11 11', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }))
    }

    function CheckIcon({ size = 16 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'm5 12.5 4.4 4.4L19 7.2', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    const STYLES = `
.dshpe-icon-btn { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; padding: 0; border: 0; border-radius: 999px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; flex: none; }
.dshpe-icon-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.dshpe-icon-btn[aria-expanded="true"] { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-brand-primary); }
.dshpe-icon-btn:focus-visible, .dshpe-btn:focus-visible, .dshpe-input:focus-visible, .dshpe-select:focus-visible, .dshpe-choice:focus-visible, .dshpe-details summary:focus-visible, .dshpe-radio-row input:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.dshpe-icon-btn:disabled { opacity: .42; cursor: default; }
.dshpe-spin { animation: dshpe-spin 1s linear infinite; }
@keyframes dshpe-spin { to { transform: rotate(360deg); } }
.dshpe-dock { position: relative; box-sizing: border-box; width: 100%; max-width: 950px; margin: 0 auto 8px; padding: 0 16px; }
.dshpe-card { box-sizing: border-box; width: 100%; margin: 0 auto; padding: 12px 14px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 14px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px; }
.dshpe-card:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.dshpe-card *, .dshpe-card *::before, .dshpe-card *::after { box-sizing: border-box; }
.dshpe-sr { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.dshpe-header { display: flex; align-items: flex-start; gap: 8px; }
.dshpe-header-icon { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; flex: none; color: var(--dsw-alias-brand-primary); }
.dshpe-heading { min-width: 0; flex: 1; }
.dshpe-title { margin: 0; font-size: 13px; line-height: 20px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.dshpe-scope { margin-top: 2px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.dshpe-close { flex: none; width: 26px; height: 26px; margin: -2px -4px 0 0; }
.dshpe-body { margin-top: 10px; }
.dshpe-loading { display: flex; align-items: center; gap: 10px; min-height: 36px; }
.dshpe-loading-icon { display: inline-flex; flex: none; color: var(--dsw-alias-brand-primary); }
.dshpe-loading-text { min-width: 0; flex: 1; }
.dshpe-muted { color: var(--dsw-alias-label-secondary); }
.dshpe-small { font-size: 12px; line-height: 18px; }
.dshpe-understanding { padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px; background: var(--dsw-alias-bg-layer-2); }
.dshpe-label { margin-bottom: 4px; font-size: 12px; line-height: 18px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.dshpe-field-label { display: block; margin: 10px 0 4px; font-size: 12px; line-height: 18px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.dshpe-textarea, .dshpe-input, .dshpe-select { display: block; width: 100%; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-family: inherit; font-size: 13px; line-height: 20px; }
.dshpe-textarea { min-height: 86px; max-height: 220px; padding: 8px 10px; resize: vertical; overflow: auto; }
.dshpe-textarea[readonly] { resize: none; color: var(--dsw-alias-label-primary); opacity: 1; }
.dshpe-input, .dshpe-select { height: 34px; padding: 5px 9px; }
.dshpe-select { cursor: pointer; }
.dshpe-notice { margin-top: 8px; padding: 7px 9px; border: 1px solid var(--dsw-alias-state-warn-primary); border-radius: 8px; color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 18px; }
.dshpe-error { margin-top: 10px; padding: 8px 10px; border: 1px solid var(--dsw-alias-state-error-primary); border-radius: 8px; color: var(--dsw-alias-state-error-primary); font-size: 12px; line-height: 18px; }
.dshpe-details { margin-top: 8px; }
.dshpe-details summary { cursor: pointer; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 20px; font-weight: 500; list-style-position: inside; }
.dshpe-notes { margin: 4px 0 0; padding-left: 18px; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 19px; }
.dshpe-notes li + li { margin-top: 2px; }
.dshpe-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 12px; }
.dshpe-actions-end { margin-left: auto; }
.dshpe-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 32px; padding: 5px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-family: inherit; font-size: 12px; line-height: 18px; font-weight: 500; cursor: pointer; }
.dshpe-btn:hover:not(:disabled) { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-brand-primary); }
.dshpe-btn-primary { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-bg-base); }
.dshpe-btn-primary:hover:not(:disabled) { border-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-bg-base); opacity: .88; }
.dshpe-btn:disabled { opacity: .45; cursor: default; }
.dshpe-question { margin-top: 10px; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-2); font-size: 13px; line-height: 20px; font-weight: 500; }
.dshpe-choices { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.dshpe-choice { padding: 4px 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-family: inherit; font-size: 12px; line-height: 18px; cursor: pointer; }
.dshpe-choice:hover { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.dshpe-applied { display: flex; align-items: center; gap: 8px; min-height: 38px; padding: 6px 8px 6px 12px; }
.dshpe-applied-icon { display: inline-flex; flex: none; color: var(--dsw-alias-state-success-primary); }
.dshpe-applied-main { min-width: 0; flex: 1; }
.dshpe-applied-title { margin: 0; font-size: 12px; line-height: 18px; font-weight: 600; }
.dshpe-applied-sub { overflow: hidden; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; text-overflow: ellipsis; white-space: nowrap; }
.dshpe-page { display: flex; flex-direction: column; gap: 24px; width: 100%; max-width: 720px; min-width: 0; padding: 8px 0; color: var(--dsw-alias-label-primary); font-size: 13px; line-height: 20px; }
.dshpe-page *, .dshpe-page *::before, .dshpe-page *::after { box-sizing: border-box; }
.dshpe-page-head { display: flex; flex-direction: column; gap: 6px; }
.dshpe-page-title { margin: 0; font-size: 18px; line-height: 28px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.dshpe-page-intro { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 20px; }
.dshpe-page-group { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.dshpe-page-group-title { margin: 0; font-size: 13px; line-height: 22px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.dshpe-settings-card { min-width: 0; padding: 0 16px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 14px; background: var(--dsw-alias-bg-layer-1); }
.dshpe-page-loading { display: flex; align-items: center; gap: 10px; min-height: 64px; color: var(--dsw-alias-label-secondary); }
.dshpe-model-controls { padding: 10px 0 12px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dshpe-page-privacy { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.dshpe-page-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.dshpe-radio-row { display: flex; align-items: flex-start; gap: 10px; padding: 10px 0; cursor: pointer; }
.dshpe-settings-card > .dshpe-radio-row + .dshpe-radio-row { border-top: 1px solid var(--dsw-alias-border-l1); }
.dshpe-radio-row input { margin: 3px 0 0; accent-color: var(--dsw-alias-brand-primary); }
.dshpe-radio-text { min-width: 0; flex: 1; }
.dshpe-radio-title { font-size: 13px; line-height: 20px; }
.dshpe-radio-hint { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 18px; }
.dshpe-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; }
.dshpe-field { min-width: 0; }
.dshpe-field .dshpe-field-label { margin-top: 0; }
@media (max-width: 520px) { .dshpe-card { padding: 10px 11px; border-radius: 12px; } .dshpe-actions-end { margin-left: 0; } }
@media (prefers-reduced-motion: reduce) { .dshpe-spin { animation: none; } }
`

    function styleNode() {
      return h('style', { key: 'dshpe-style' }, STYLES)
    }

    function makeSessionStore() {
      let snapshot = {
        phase: 'idle',
        originalSnapshot: null,
        originalKey: null,
        originalAttachmentKey: null,
        result: null,
        previewText: '',
        previewEdited: false,
        notice: null,
        error: null,
        backup: null,
        pendingClarification: null,
      }
      const listeners = new Set()
      const emit = () => { for (const listener of listeners) listener() }
      return {
        getSnapshot: () => snapshot,
        subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener) },
        update: (patch) => {
          const next = typeof patch === 'function' ? patch(snapshot) : { ...snapshot, ...patch }
          if (next === snapshot) return
          // Preserve snapshot identity only when callers explicitly return the same object.
          let changed = false
          for (const key of Object.keys(next)) if (next[key] !== snapshot[key]) { changed = true; break }
          if (!changed) return
          snapshot = next
          emit()
        },
      }
    }

    function resetForIdle(extra = {}) {
      return {
        phase: 'idle', originalSnapshot: null, originalKey: null, result: null,
        originalAttachmentKey: null, pendingClarification: null,
        previewText: '', previewEdited: false, notice: null, error: null, backup: null, ...extra,
      }
    }

    return {
      inject: ['slots', 'sessions', 'locale'],
      apply(ctx) {
        const globalPrefs = makeGlobalPrefs()
        const sessionStores = new Map()
        const controllers = new Map()
        let requestSeq = 0
        let optionsInFlight = false
        let optionsSucceeded = false
        const focusRegistry = new Map()
        function focusEntryFor(sessionId) {
          let entry = focusRegistry.get(sessionId)
          if (!entry) {
            entry = { trigger: null }
            focusRegistry.set(sessionId, entry)
          }
          return entry
        }
        function scheduleFocusTrigger(sessionId) {
          const trigger = focusEntryFor(sessionId).trigger
          if (!trigger || typeof trigger.focus !== 'function') return
          setTimeout(() => {
            try { trigger.focus() } catch { /* focus is best-effort */ }
          }, 0)
        }
        const t = typeof ctx.locale?.bind === 'function' ? ctx.locale.bind(NS) : fallbackT

        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'prompt-enhancer: dictionaries')
        ctx.effect(() => () => {
          for (const entry of controllers.values()) {
            try { entry.controller.abort() } catch { /* already aborted */ }
          }
          controllers.clear()
        }, 'prompt-enhancer: in-flight requests')

        function storeFor(sessionId) {
          let store = sessionStores.get(sessionId)
          if (!store) {
            store = makeSessionStore()
            sessionStores.set(sessionId, store)
          }
          return store
        }

        function loadOptions(force = false) {
          if (optionsInFlight || (optionsSucceeded && !force)) return
          optionsInFlight = true
          apiJson(API_OPTIONS).then((data) => {
            optionsSucceeded = true
            globalPrefs.setServerOptions(data.defaults, data.catalog)
          }).catch((error) => {
            globalPrefs.setLoadError(error)
          }).finally(() => {
            optionsInFlight = false
          })
        }
        loadOptions()

        function cancelRequest(sessionId, { silent = false } = {}) {
          const active = controllers.get(sessionId)
          if (active) {
            controllers.delete(sessionId)
            try { active.controller.abort() } catch { /* already aborted */ }
          }
          if (!silent) {
            const store = storeFor(sessionId)
            const state = store.getSnapshot()
            if (state.phase === 'loading') {
              store.update(resetForIdle())
              scheduleFocusTrigger(sessionId)
            }
          }
        }

        function localErrorText(error) {
          const key = errorKeyFor(error)
          return key === null ? null : t(key)
        }

        async function startEnhancement({
          sessionId, input, inputActions, snapshotOverride = null, clarification = null, expectedAttachmentKey = null,
        }) {
          const store = storeFor(sessionId)
          const previous = store.getSnapshot()
          if (previous.phase === 'loading') return
          const view = readDraft(ctx, sessionId, input)
          const snapshot = snapshotOverride === null ? view.snapshot : cloneSnapshot(snapshotOverride)
          const originalKey = clientDraftKey(snapshot)
          const originalAttachmentKey = view.attachmentKey
          if (snapshotOverride !== null && (view.key !== originalKey
            || (expectedAttachmentKey !== null && expectedAttachmentKey !== originalAttachmentKey))) {
            store.update({ ...previous, notice: 'draft_changed' })
            return
          }
          if (snapshot.text.trim() === '') {
            store.update({ ...previous, phase: 'error', error: { code: 'empty_draft' }, notice: null })
            return
          }
          if (!canApplyPhase(view.phase)) {
            store.update({ ...previous, phase: 'error', error: { code: 'blocked_phase' }, notice: null })
            return
          }

          cancelRequest(sessionId, { silent: true })
          const requestId = ++requestSeq
          const controller = new AbortController()
          controllers.set(sessionId, { id: requestId, controller, inputActions })
          store.update({
            ...previous,
            phase: 'loading',
            originalSnapshot: snapshot,
            originalKey,
            originalAttachmentKey,
            result: null,
            previewText: '',
            previewEdited: false,
            notice: null,
            error: null,
            backup: null,
            pendingClarification: clarification,
          })

          try {
            const attachments = await collectAttachments(ctx, sessionId, input, controller.signal)
            if (controller.signal.aborted) return
            const prefs = effectivePrefs(globalPrefs.getSnapshot())
            const data = await apiJson(API_ENHANCE, {
              method: 'POST',
              signal: controller.signal,
              body: {
                sessionId,
                draft: snapshot,
                attachments,
                preferences: { followSessionModel: prefs.followSessionModel, modelOverride: prefs.modelOverride },
                ...(clarification === null ? {} : { clarification }),
              },
            })
            if (controllers.get(sessionId)?.id !== requestId || controller.signal.aborted) return
            controllers.delete(sessionId)
            const result = data.result
            const currentStore = storeFor(sessionId)
            const after = currentStore.getSnapshot()
            if (after.phase !== 'loading' || after.originalKey !== originalKey) return
            await handleResponse({
              sessionId, store: currentStore, result, originalSnapshot: snapshot, originalKey, originalAttachmentKey,
              inputActions, prefs, attachmentCount: attachments.length,
            })
          } catch (error) {
            if (controller.signal.aborted || (error && error.name === 'AbortError')) return
            if (controllers.get(sessionId)?.id !== requestId) return
            controllers.delete(sessionId)
            const currentStore = storeFor(sessionId)
            const after = currentStore.getSnapshot()
            if (after.phase !== 'loading' || after.originalKey !== originalKey) return
            currentStore.update({ ...after, phase: 'error', error: { code: error?.code || 'error', message: error?.message || '' }, notice: null })
          }
        }

        async function handleResponse({
          sessionId, store, result, originalSnapshot, originalKey, originalAttachmentKey, inputActions, prefs, attachmentCount,
        }) {
          const state = store.getSnapshot()
          if (state.originalKey !== originalKey) return
          if (result.action === 'rewrite' && prefs.applyMode === 'direct') {
            const live = readDraft(ctx, sessionId, null)
            if (canApplyPhase(live.phase) && live.key === originalKey && live.attachmentKey === originalAttachmentKey) {
              const snapshot = normalizeClientSnapshot(result.enhancedDraft)
              const ok = await applySnapshot(ctx, sessionId, inputActions, snapshot)
              if (ok) {
                store.update({
                  phase: 'applied',
                  result: { ...result, meta: { ...result.meta, attachmentCount: Math.max(result.meta?.attachmentCount ?? 0, attachmentCount) } },
                  originalSnapshot, originalKey, originalAttachmentKey,
                  previewText: '', previewEdited: false, notice: null, error: null, pendingClarification: null,
                  backup: {
                    beforeSnapshot: originalSnapshot,
                    beforeKey: originalKey,
                    beforeAttachmentKey: originalAttachmentKey,
                    afterSnapshot: snapshot,
                    afterSignature: clientDraftSignature(snapshot),
                    afterAttachmentKey: originalAttachmentKey,
                    appliedText: snapshot.text,
                    direct: true,
                  },
                })
                return
              }
            }
            store.update({
              ...store.getSnapshot(), phase: 'preview', result,
              previewText: result.action === 'keep' ? originalSnapshot.text : result.enhancedText,
              previewEdited: false, notice: 'draft_changed', error: null, pendingClarification: null,
            })
            return
          }
          store.update({
            ...store.getSnapshot(), phase: result.action === 'clarify' ? 'clarify' : 'preview', result,
            previewText: result.action === 'keep' ? originalSnapshot.text : (result.enhancedText ?? ''),
            previewEdited: false, notice: null, error: null, pendingClarification: null,
          })
        }

        async function applyPreview({ sessionId, inputActions }) {
          const store = storeFor(sessionId)
          const state = store.getSnapshot()
          if (state.phase !== 'preview' || !state.result || state.result.action !== 'rewrite') return
          const live = readDraft(ctx, sessionId, null)
          if (!canApplyPhase(live.phase) || live.key !== state.originalKey
            || live.attachmentKey !== state.originalAttachmentKey) {
            store.update({ ...state, notice: 'draft_changed' })
            return
          }
          const structured = state.result.meta?.structured === true
          let nextSnapshot
          if (structured) {
            nextSnapshot = normalizeClientSnapshot(state.result.enhancedDraft)
          } else if (state.previewEdited) {
            const editedText = state.previewText.trim()
            if (editedText === '') {
              store.update({ ...state, notice: 'empty_preview' })
              return
            }
            nextSnapshot = { text: editedText, references: [], quotes: [] }
          } else {
            nextSnapshot = normalizeClientSnapshot(state.result.enhancedDraft)
          }
          const ok = await applySnapshot(ctx, sessionId, inputActions, nextSnapshot)
          if (!ok) {
            store.update({ ...state, phase: 'error', error: { code: 'apply_failed' }, notice: null })
            return
          }
          store.update({
            ...store.getSnapshot(), phase: 'applied',
            backup: {
              beforeSnapshot: cloneSnapshot(state.originalSnapshot),
              beforeKey: state.originalKey,
              beforeAttachmentKey: state.originalAttachmentKey,
              afterSnapshot: nextSnapshot,
              afterSignature: clientDraftSignature(nextSnapshot),
              afterAttachmentKey: state.originalAttachmentKey,
              appliedText: nextSnapshot.text,
              direct: false,
            },
            previewText: '', previewEdited: false, notice: null, error: null,
          })
        }

        async function restoreOriginal({ sessionId, inputActions }) {
          const store = storeFor(sessionId)
          const state = store.getSnapshot()
          if (state.phase !== 'applied' || !state.backup) return
          const live = readDraft(ctx, sessionId, null)
          if (live.signature !== state.backup.afterSignature
            || live.attachmentKey !== state.backup.afterAttachmentKey) {
            store.update(resetForIdle())
            return
          }
          const ok = await applySnapshot(ctx, sessionId, inputActions, state.backup.beforeSnapshot)
          if (!ok) {
            store.update({ ...state, phase: 'error', error: { code: 'restore_failed' }, backup: null })
            return
          }
          store.update(resetForIdle())
          scheduleFocusTrigger(sessionId)
        }

        function invalidateIfEdited(sessionId, input) {
          const store = storeFor(sessionId)
          const state = store.getSnapshot()
          if (state.phase !== 'applied' || !state.backup) return
          const live = readDraft(ctx, sessionId, input)
          if (live.signature !== state.backup.afterSignature
            || live.attachmentKey !== state.backup.afterAttachmentKey) {
            store.update(resetForIdle())
          }
        }

        function retryRequest({ sessionId, input, inputActions }) {
          const store = storeFor(sessionId)
          const state = store.getSnapshot()
          if (state.originalSnapshot === null) return
          startEnhancement({
            sessionId, input, inputActions, snapshotOverride: state.originalSnapshot,
            clarification: state.pendingClarification ?? null, expectedAttachmentKey: state.originalAttachmentKey,
          })
        }

        function closeSuggestion(sessionId) {
          const store = storeFor(sessionId)
          const state = store.getSnapshot()
          if (state.phase === 'loading') { cancelRequest(sessionId); return }
          if (state.phase === 'applied') return
          store.update(resetForIdle())
          scheduleFocusTrigger(sessionId)
        }

        function useSessionStore(sessionId) {
          const store = storeFor(sessionId)
          return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
        }
        function useGlobalPrefs() {
          return useSyncExternalStore(globalPrefs.subscribe, globalPrefs.getSnapshot, globalPrefs.getSnapshot)
        }

        function PromptEnhanceButton(props) {
          const { sessionId, useInput, inputActions, t: propsT } = props
          const tr = typeof propsT === 'function' ? propsT : t
          const input = useInput((snapshot) => snapshot)
          const state = useSessionStore(sessionId)
          const loading = state.phase === 'loading'
          const pending = state.phase === 'preview' || state.phase === 'clarify' || state.phase === 'error'
          const applied = state.phase === 'applied'
          const hasText = typeof input?.draft === 'string' && input.draft.trim() !== ''
          const disabled = !loading && (!hasText || pending || applied)
          const label = loading ? tr('action.cancel') : pending ? tr('action.pending') : applied ? tr('action.applied') : tr('action.enhance')
          const panelId = 'dshpe-panel-' + sessionId
          const setTriggerRef = useCallback((node) => {
            const entry = focusEntryFor(sessionId)
            if (node) entry.trigger = node
            else if (entry.trigger) entry.trigger = null
          }, [sessionId])
          const onClick = () => {
            if (loading) { cancelRequest(sessionId); return }
            if (pending || applied) return
            startEnhancement({ sessionId, input, inputActions })
          }
          return h(React.Fragment, null,
            styleNode(),
            h('button', {
              type: 'button', className: 'dshpe-icon-btn', title: label, 'aria-label': label,
              'aria-busy': loading, 'aria-expanded': pending,
              'aria-controls': pending ? panelId : undefined, disabled, onClick, ref: setTriggerRef,
            }, loading ? h(Spinner, { size: 16 }) : h(SparkleIcon, { size: 17 })))
        }

        function NotesBlock({ title, items }) {
          if (!Array.isArray(items) || items.length === 0) return null
          return h('div', { className: 'dshpe-details' },
            h('details', null,
              h('summary', null, title),
              h('ul', { className: 'dshpe-notes' }, items.map((item, index) => h('li', { key: index }, item)))))
        }

        function scopeText(tr, meta) {
          if (!meta) return null
          let base
          if (meta.contextMode === 'workspace_search') base = format(tr('panel.scope.workspace'), { count: meta.workspaceSessions || 0 })
          else if (meta.contextMode === 'current_session') base = format(tr('panel.scope.current'), { count: meta.historyMessages || 0 })
          else base = tr('panel.scope.none')
          const haveDetailedCounts = meta.extractedTextCount !== undefined || meta.imagesIncluded !== undefined || meta.metadataOnlyCount !== undefined
          if (haveDetailedCounts) {
            if (meta.extractedTextCount > 0) base += format(tr('panel.scope.textFiles'), { count: meta.extractedTextCount })
            if (meta.imagesIncluded > 0) base += format(tr('panel.scope.images'), { count: meta.imagesIncluded })
            if (meta.metadataOnlyCount > 0) base += format(tr('panel.scope.metadataOnly'), { count: meta.metadataOnlyCount })
          } else if (meta.attachmentCount > 0) {
            base += format(tr('panel.scope.attachments'), { count: meta.attachmentCount })
          }
          return base
        }

        function SettingsForm({ tr, global, onClose }) {
          const initial = useMemo(() => effectivePrefs(global), [global.loaded, global.stored, global.serverDefaults])
          const [applyMode, setApplyMode] = useState(initial.applyMode)
          const [followSessionModel, setFollowSessionModel] = useState(initial.followSessionModel)
          const [provider, setProvider] = useState(initial.modelOverride?.provider ?? '')
          const [model, setModel] = useState(initial.modelOverride?.model ?? '')
          const [effort, setEffort] = useState(initial.modelOverride?.reasoningEffort ?? '')
          const [saved, setSaved] = useState(false)
          const [settingsError, setSettingsError] = useState(null)
          const groups = Array.isArray(global.catalog?.groups) ? global.catalog.groups : []
          const providerGroup = groups.find((group) => group.id === provider)
          const models = Array.isArray(providerGroup?.models) ? providerGroup.models : []
          const selectedModel = models.find((entry) => entry.id === model)
          const efforts = Array.isArray(selectedModel?.reasoning?.efforts) ? selectedModel.reasoning.efforts : []
          const catalogUsable = groups.length > 0

          const changeProvider = (nextProvider) => {
            setProvider(nextProvider)
            const nextGroup = groups.find((group) => group.id === nextProvider)
            const nextModel = nextGroup?.models?.[0]?.id ?? ''
            setModel(nextModel)
            setEffort('')
            setSaved(false)
          }
          const changeModel = (nextModel) => {
            setModel(nextModel)
            setEffort('')
            setSaved(false)
          }
          const submit = (event) => {
            event.preventDefault()
            setSettingsError(null)
            let modelOverride = null
            if (!followSessionModel) {
              if (provider.trim() === '' || model.trim() === '') {
                setSettingsError(tr('error.modelUnavailable'))
                return
              }
              modelOverride = { provider: provider.trim(), model: model.trim(), ...(effort === '' ? {} : { reasoningEffort: effort }) }
            }
            globalPrefs.save({ applyMode, followSessionModel, modelOverride })
            setSaved(true)
          }

          let modelControls = null
          if (!followSessionModel) {
            const fields = catalogUsable
              ? h('div', { className: 'dshpe-grid' },
                h('label', { className: 'dshpe-field' }, h('span', { className: 'dshpe-field-label' }, tr('settings.provider')),
                  h('select', { className: 'dshpe-select', value: provider, onChange: (event) => changeProvider(event.target.value) },
                    h('option', { value: '' }, '—'),
                    groups.map((group) => h('option', { key: group.id, value: group.id }, group.name || group.id)))),
                h('label', { className: 'dshpe-field' }, h('span', { className: 'dshpe-field-label' }, tr('settings.modelName')),
                  h('select', { className: 'dshpe-select', value: model, onChange: (event) => changeModel(event.target.value) },
                    h('option', { value: '' }, '—'),
                    models.map((entry) => h('option', { key: entry.id, value: entry.id }, entry.name || entry.id)))))
              : h('div', { className: 'dshpe-grid' },
                h('label', { className: 'dshpe-field' }, h('span', { className: 'dshpe-field-label' }, tr('settings.provider')),
                  h('input', { className: 'dshpe-input', value: provider, placeholder: tr('settings.manualProvider'), onChange: (event) => { setProvider(event.target.value); setSaved(false) } })),
                h('label', { className: 'dshpe-field' }, h('span', { className: 'dshpe-field-label' }, tr('settings.modelName')),
                  h('input', { className: 'dshpe-input', value: model, placeholder: tr('settings.manualModel'), onChange: (event) => { setModel(event.target.value); setSaved(false) } })))
            modelControls = h('div', { className: 'dshpe-model-controls' },
              !catalogUsable ? h('div', { className: 'dshpe-small dshpe-muted', style: { marginBottom: '8px' } }, tr('settings.noCatalog')) : null,
              fields,
              efforts.length > 0 ? h('label', { className: 'dshpe-field', style: { display: 'block', marginTop: '10px' } },
                h('span', { className: 'dshpe-field-label' }, tr('settings.effort')),
                h('select', { className: 'dshpe-select', value: effort, onChange: (event) => { setEffort(event.target.value); setSaved(false) } },
                  h('option', { value: '' }, tr('settings.effortDefault')),
                  efforts.map((entry) => h('option', { key: entry.id, value: entry.id }, entry.name || entry.id)))) : null)
          }

          return h('form', {
            className: 'dshpe-page', onSubmit: submit, 'aria-labelledby': 'dshpe-settings-title',
          },
            h('div', { className: 'dshpe-page-head' },
              h('h2', { id: 'dshpe-settings-title', className: 'dshpe-page-title' }, tr('settings.title')),
              h('p', { className: 'dshpe-page-intro' }, tr('settings.pageIntro'))),
            h('section', { className: 'dshpe-page-group', 'aria-labelledby': 'dshpe-settings-apply' },
              h('h3', { id: 'dshpe-settings-apply', className: 'dshpe-page-group-title' }, tr('settings.applyMode')),
              h('div', { className: 'dshpe-settings-card' },
                h('label', { className: 'dshpe-radio-row' },
                  h('input', { type: 'radio', name: 'dshpe-apply-mode', value: 'preview', checked: applyMode === 'preview', onChange: () => { setApplyMode('preview'); setSaved(false) } }),
                  h('span', { className: 'dshpe-radio-text' }, h('span', { className: 'dshpe-radio-title' }, tr('settings.preview')), h('span', { className: 'dshpe-radio-hint', style: { display: 'block' } }, tr('settings.previewHint')))),
                h('label', { className: 'dshpe-radio-row' },
                  h('input', { type: 'radio', name: 'dshpe-apply-mode', value: 'direct', checked: applyMode === 'direct', onChange: () => { setApplyMode('direct'); setSaved(false) } }),
                  h('span', { className: 'dshpe-radio-text' }, h('span', { className: 'dshpe-radio-title' }, tr('settings.direct')), h('span', { className: 'dshpe-radio-hint', style: { display: 'block' } }, tr('settings.directHint')))))),
            h('section', { className: 'dshpe-page-group', 'aria-labelledby': 'dshpe-settings-model' },
              h('h3', { id: 'dshpe-settings-model', className: 'dshpe-page-group-title' }, tr('settings.model')),
              h('div', { className: 'dshpe-settings-card' },
                h('label', { className: 'dshpe-radio-row' },
                  h('input', { type: 'radio', name: 'dshpe-model-mode', value: 'follow', checked: followSessionModel, onChange: () => { setFollowSessionModel(true); setSaved(false) } }),
                  h('span', { className: 'dshpe-radio-text' }, h('span', { className: 'dshpe-radio-title' }, tr('settings.followSession')), h('span', { className: 'dshpe-radio-hint', style: { display: 'block' } }, tr('settings.followSessionHint')))),
                h('label', { className: 'dshpe-radio-row' },
                  h('input', { type: 'radio', name: 'dshpe-model-mode', value: 'dedicated', checked: !followSessionModel, onChange: () => { setFollowSessionModel(false); setSaved(false) } }),
                  h('span', { className: 'dshpe-radio-text' }, h('span', { className: 'dshpe-radio-title' }, tr('settings.dedicated')), h('span', { className: 'dshpe-radio-hint', style: { display: 'block' } }, tr('settings.dedicatedHint')))),
                modelControls)),
            h('p', { className: 'dshpe-page-privacy' }, tr('settings.privacy')),
            settingsError ? h('div', { className: 'dshpe-error', role: 'alert' }, settingsError) : null,
            saved && !settingsError ? h('div', { className: 'dshpe-small', style: { marginTop: '8px', color: 'var(--dsw-alias-state-success-primary)' }, role: 'status' }, tr('settings.saved')) : null,
            h('div', { className: 'dshpe-page-actions' },
              h('button', { type: 'submit', className: 'dshpe-btn dshpe-btn-primary' }, tr('settings.save')),
              h('button', { type: 'button', className: 'dshpe-btn', onClick: onClose }, tr('settings.cancel'))))
        }

        function EnhancerSettingsPage(props) {
          const tr = typeof props.t === 'function' ? props.t : t
          const global = useGlobalPrefs()
          useEffect(() => {
            const snapshot = globalPrefs.getSnapshot()
            if (!snapshot.loaded || snapshot.error) loadOptions(true)
          }, [])
          if (!(global.loaded || global.error)) {
            return h(React.Fragment, null, styleNode(),
              h('div', { className: 'dshpe-page', 'aria-busy': true },
                h('div', { className: 'dshpe-page-head' },
                  h('h2', { id: 'dshpe-settings-title', className: 'dshpe-page-title' }, tr('settings.title')),
                  h('p', { className: 'dshpe-page-intro' }, tr('settings.pageIntro'))),
                h('div', { className: 'dshpe-settings-card dshpe-page-loading' },
                  h(Spinner, { size: 18 }),
                  h('span', null, tr('settings.loadingOptions')))))
          }
          return h(React.Fragment, null, styleNode(),
            h(SettingsForm, { tr, global, onClose: typeof props.close === 'function' ? props.close : () => {} }))
        }

        function PromptEnhanceDock(props) {
          const { sessionId, useInput, inputActions, t: propsT } = props
          const tr = typeof propsT === 'function' ? propsT : t
          const input = useInput((snapshot) => snapshot)
          const state = useSessionStore(sessionId)
          const [answer, setAnswer] = useState('')
          const live = readDraft(ctx, sessionId, input)
          const liveKey = live.key
          const draftsChanged = state.originalKey !== null
            && (liveKey !== state.originalKey || live.attachmentKey !== state.originalAttachmentKey)
          const titleId = 'dshpe-title-' + sessionId
          const panelId = 'dshpe-panel-' + sessionId
          const cardRef = useRef(null)
          const previousPhaseRef = useRef(state.phase)

          useEffect(() => {
            invalidateIfEdited(sessionId, input)
          }, [sessionId, input?.draftRev, input?.draft, input?.occurrences, input?.attachmentIds])

          useEffect(() => {
            setAnswer('')
          }, [sessionId, state.result?.question])

          useEffect(() => {
            const previous = previousPhaseRef.current
            previousPhaseRef.current = state.phase
            if (previous !== state.phase && ['preview', 'clarify', 'error', 'applied'].includes(state.phase)) {
              const card = cardRef.current
              if (card && typeof card.focus === 'function') card.focus()
            }
          }, [state.phase])

          if (state.phase === 'idle') return null

          const closeButton = h('button', {
            type: 'button', className: 'dshpe-icon-btn dshpe-close', 'aria-label': tr('panel.close'),
            title: tr('panel.close'), onClick: () => closeSuggestion(sessionId),
          }, h(CloseIcon, { size: 16 }))
          const cardHeader = (titleKey, scope) => h('div', { className: 'dshpe-header' },
            h('span', { className: 'dshpe-header-icon' }, h(SparkleIcon, { size: 16 })),
            h('div', { className: 'dshpe-heading' },
              h('h2', { id: titleId, className: 'dshpe-title' }, tr(titleKey)),
              scope ? h('div', { className: 'dshpe-scope' }, scope) : null),
            closeButton)

          let content = null
          if (state.phase === 'loading') {
            content = h('div', {
              className: 'dshpe-card', id: panelId, ref: cardRef, tabIndex: -1,
              role: 'region', 'aria-labelledby': titleId,
            },
              cardHeader('panel.title', null),
              h('div', { className: 'dshpe-body', 'aria-busy': true },
                h('div', { className: 'dshpe-loading' },
                  h('span', { className: 'dshpe-loading-icon' }, h(Spinner, { size: 18 })),
                  h('div', { className: 'dshpe-loading-text' },
                    h('div', null, tr('panel.loading')),
                    h('div', { className: 'dshpe-muted dshpe-small' }, tr('panel.loadingHint')))),
                h('div', { className: 'dshpe-actions' }, h('button', { type: 'button', className: 'dshpe-btn', onClick: () => cancelRequest(sessionId) }, tr('panel.cancel')))))
          } else if (state.phase === 'preview' && state.result) {
            const result = state.result
            const meta = result.meta || {}
            const structured = meta.structured === true
            const isKeep = result.action === 'keep'
            const canEdit = !structured && !isKeep
            const applyDisabled = isKeep || draftsChanged || !canApplyPhase(live.phase) || (!structured && state.previewEdited && state.previewText.trim() === '')
            const header = cardHeader('panel.title', scopeText(tr, meta))
            const previewEditor = isKeep
              ? h('div', { className: 'dshpe-notice', role: 'status' }, tr('panel.noChange'))
              : h(React.Fragment, null,
                h('label', { className: 'dshpe-field-label', htmlFor: 'dshpe-preview-' + sessionId }, tr('panel.preview')),
                h('textarea', {
                  id: 'dshpe-preview-' + sessionId, className: 'dshpe-textarea',
                  value: state.previewText, readOnly: !canEdit, spellCheck: false,
                  'aria-describedby': 'dshpe-hint-' + sessionId,
                  onChange: canEdit ? (event) => storeFor(sessionId).update({
                    ...storeFor(sessionId).getSnapshot(), previewText: event.target.value, previewEdited: true, notice: null,
                  }) : undefined,
                }),
                h('div', {
                  id: 'dshpe-hint-' + sessionId, className: 'dshpe-muted dshpe-small', style: { marginTop: '4px' },
                }, structured ? tr('panel.protectedReadOnly') : tr('panel.previewHint')))
            let warningText = null
            if (draftsChanged || state.notice === 'draft_changed') warningText = tr('panel.draftChanged')
            else if ((!structured && state.previewEdited && state.previewText.trim() === '') || state.notice === 'empty_preview') warningText = tr('error.empty')
            else if (!canApplyPhase(live.phase)) warningText = tr('error.blocked')
            const warningId = 'dshpe-warning-' + sessionId
            const warning = warningText ? h('div', { id: warningId, className: 'dshpe-notice', role: 'alert' }, warningText) : null
            const actions = h('div', { className: 'dshpe-actions' },
              !isKeep ? h('button', {
                type: 'button', className: 'dshpe-btn dshpe-btn-primary', disabled: applyDisabled,
                'aria-describedby': warningText ? warningId : 'dshpe-hint-' + sessionId,
                onClick: () => applyPreview({ sessionId, inputActions }),
              }, tr('panel.apply')) : null,
              h('button', {
                type: 'button', className: 'dshpe-btn', onClick: () => closeSuggestion(sessionId),
              }, isKeep ? tr('panel.close') : tr('panel.discard')))
            const previewBody = h('div', { className: 'dshpe-body' },
              h('div', { className: 'dshpe-understanding' },
                h('div', { className: 'dshpe-label' }, tr('panel.understanding')),
                h('div', null, result.understanding)),
              previewEditor,
              warning,
              h(NotesBlock, { title: tr('panel.contextNotes'), items: result.contextNotes }),
              h(NotesBlock, { title: tr('panel.changes'), items: result.changes }),
              h(NotesBlock, { title: tr('panel.assumptions'), items: result.assumptions }),
              actions)
            content = h('div', {
              className: 'dshpe-card', id: panelId, ref: cardRef, tabIndex: -1,
              role: 'region', 'aria-labelledby': titleId,
            }, header, previewBody)
          } else if (state.phase === 'clarify' && state.result) {
            const question = state.result.question || ''
            const options = Array.isArray(state.result.options) ? state.result.options : []
            const submitAnswer = (value) => {
              const trimmed = String(value || '').trim()
              if (trimmed === '' || draftsChanged) return
              setAnswer('')
              startEnhancement({
                sessionId, input, inputActions, snapshotOverride: state.originalSnapshot,
                clarification: { question, answer: trimmed }, expectedAttachmentKey: state.originalAttachmentKey,
              })
            }
            content = h('div', {
              className: 'dshpe-card', id: panelId, ref: cardRef, tabIndex: -1,
              role: 'region', 'aria-labelledby': titleId,
            },
              cardHeader('clarify.title', scopeText(tr, state.result.meta || {})),
              h('div', { className: 'dshpe-body' },
                h('div', { className: 'dshpe-understanding' }, state.result.understanding),
                h('div', { className: 'dshpe-question' }, question),
                options.length > 0 ? h('div', { className: 'dshpe-choices' }, options.map((option, index) => h('button', { key: index, type: 'button', className: 'dshpe-choice', disabled: draftsChanged, onClick: () => submitAnswer(option) }, option))) : null,
                draftsChanged ? h('div', { className: 'dshpe-notice', role: 'alert' }, tr('panel.draftChanged')) : null,
                h('label', { className: 'dshpe-field-label', htmlFor: 'dshpe-answer-' + sessionId }, tr('clarify.answerLabel')),
                h('textarea', { id: 'dshpe-answer-' + sessionId, className: 'dshpe-textarea', value: answer, placeholder: tr('clarify.placeholder'), disabled: draftsChanged, onChange: (event) => setAnswer(event.target.value) }),
                h('div', { className: 'dshpe-actions' },
                  h('button', { type: 'button', className: 'dshpe-btn dshpe-btn-primary', disabled: draftsChanged || answer.trim() === '', onClick: () => submitAnswer(answer) }, tr('clarify.submit')),
                  h('button', { type: 'button', className: 'dshpe-btn', onClick: () => closeSuggestion(sessionId) }, tr('panel.discard')))))
          } else if (state.phase === 'error') {
            let message = localErrorText(state.error) || tr('error.generic')
            if (state.error?.code === 'empty_draft') message = tr('error.empty')
            else if (state.error?.code === 'blocked_phase') message = tr('error.blocked')
            else if (state.error?.code === 'apply_failed' || state.error?.code === 'restore_failed') message = tr('error.draftChanged')
            const errorId = 'dshpe-error-' + sessionId
            content = h('div', {
              className: 'dshpe-card', id: panelId, ref: cardRef, tabIndex: -1,
              role: 'region', 'aria-labelledby': titleId, 'aria-describedby': errorId,
            },
              cardHeader('panel.title', null),
              h('div', { className: 'dshpe-body' },
                h('div', { id: errorId, className: 'dshpe-error', role: 'alert' }, message),
                state.originalSnapshot !== null ? h('div', { className: 'dshpe-actions' },
                  h('button', { type: 'button', className: 'dshpe-btn dshpe-btn-primary', disabled: draftsChanged, onClick: () => retryRequest({ sessionId, input, inputActions }) }, tr('panel.retry')),
                  h('button', { type: 'button', className: 'dshpe-btn', onClick: () => closeSuggestion(sessionId) }, tr('panel.close'))) : null))
          } else if (state.phase === 'applied' && state.backup) {
            content = h('div', {
              className: 'dshpe-card dshpe-applied', id: panelId, ref: cardRef, tabIndex: -1,
              role: 'region', 'aria-labelledby': titleId,
            },
              h('span', { className: 'dshpe-applied-icon' }, h(CheckIcon, { size: 16 })),
              h('div', { className: 'dshpe-applied-main' },
                h('h2', { id: titleId, className: 'dshpe-applied-title' }, state.backup.direct ? tr('panel.autoApplied') : tr('panel.applied')),
                state.result?.understanding ? h('div', { className: 'dshpe-applied-sub', title: state.result.understanding }, state.result.understanding) : null),
              h('button', { type: 'button', className: 'dshpe-btn', onClick: () => restoreOriginal({ sessionId, inputActions }) }, tr('panel.restore')))
          }

          let liveAnnouncement = ''
          if (state.phase === 'loading') liveAnnouncement = tr('panel.loading')
          else if (state.phase === 'preview' && state.result) {
            liveAnnouncement = state.result.action === 'keep' ? tr('panel.noChange') : tr('a11y.previewReady')
          } else if (state.phase === 'clarify' && state.result) {
            liveAnnouncement = tr('clarify.title') + ' ' + (state.result.question || '')
          } else if (state.phase === 'applied' && state.backup) {
            liveAnnouncement = state.backup.direct ? tr('panel.autoApplied') : tr('a11y.applied')
          }
          return h(React.Fragment, null, styleNode(),
            h('div', { className: 'dshpe-dock' },
              h('span', { className: 'dshpe-sr', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' }, liveAnnouncement),
              content))
        }

        class SlotBoundary extends React.Component {
          constructor(props) { super(props); this.state = { error: null } }
          static getDerivedStateFromError(error) { return { error } }
          componentDidCatch(error, info) {
            try {
              console.error('[prompt-enhancer] slot render failed', error)
            } catch { /* diagnostics must never create another crash */ }
          }
          render() {
            if (this.state.error) {
              return h('span', { role: 'alert', style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: '12px' } },
                t('error.generic'))
            }
            return this.props.children
          }
        }
        function SafePromptEnhanceButton(props) { return h(SlotBoundary, null, h(PromptEnhanceButton, props)) }
        function SafePromptEnhanceDock(props) { return h(SlotBoundary, null, h(PromptEnhanceDock, props)) }
        function SafeEnhancerSettingsPage(props) { return h(SlotBoundary, null, h(EnhancerSettingsPage, props)) }
        function SettingsNavIcon({ size = 16 }) { return h(SparkleIcon, { size }) }

        // Opt-in, non-enumerable-by-convention test surface for Node VM tests; absent in normal pages.
        if (typeof window !== 'undefined' && window.__DSH_PROMPT_ENHANCER_TEST_HOOK__ === true) {
          window.__DSH_PROMPT_ENHANCER_TEST_API__ = {
            startEnhancement, applyPreview, restoreOriginal, invalidateIfEdited, cancelRequest,
            retryRequest, closeSuggestion, storeFor, readDraft, effectivePrefs,
            globalPrefs, clientDraftKey, clientDraftSignature,
          }
        }

        ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
          name: 'conversation.input.right', id: 'prompt-enhancer', order: 30, locale: NS,
        }, SafePromptEnhanceButton))

        ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
          name: 'conversation.input.dock', id: 'prompt-enhancer', order: 25, locale: NS,
        }, SafePromptEnhanceDock))

        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section', id: 'prompt-enhancer', order: 30,
          label: () => t('settings.title'), locale: NS,
        }, SafeEnhancerSettingsPage))

        ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
          name: 'settings.section.icon', id: 'prompt-enhancer', inline: true,
        }, SettingsNavIcon))
      },
    }
  },
})
