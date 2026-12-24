import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const CLIENT_SOURCE = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8')

function clone(input) {
  return JSON.parse(JSON.stringify(input))
}

function makeResponse(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() { return data },
  }
}

function deferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

async function waitFor(predicate, { timeout = 2000 } = {}) {
  const started = Date.now()
  while (!predicate()) {
    if (Date.now() - started > timeout) throw new Error('Timed out waiting for condition')
    await new Promise((resolve) => setTimeout(resolve, 2))
  }
}

function makeResult(overrides = {}) {
  return {
    action: 'rewrite',
    enhancedDraft: { text: 'Please implement the importer with CSV support.', references: [], quotes: [] },
    enhancedText: 'Please implement the importer with CSV support.',
    understanding: 'Implement the importer with CSV support.',
    contextNotes: ['Current draft'], changes: ['Clarified'], assumptions: [], question: null, options: [],
    meta: {
      model: { provider: 'p', model: 'm' }, contextMode: 'current_session', historyMessages: 2,
      workspaceSessions: 0, workspaceCandidates: 0, attachmentCount: 0, imagesIncluded: 0, structured: false, repaired: false, elapsedMs: 5,
    },
    ...overrides,
  }
}

function makeClient({
  initialDraft = { text: 'Build the importer', references: [], quotes: [] },
  initialPrefs = null,
  fetchHandler,
  attachments = [],
} = {}) {
  let definition
  let factory
  const storage = new Map()
  if (initialPrefs !== null) storage.set('dsh.prompt-enhancer.preferences.v1', JSON.stringify(initialPrefs))
  class FakeComponent {}
  class FakeFileReader {
    async readAsDataURL(file) {
      const bytes = Buffer.from(await file.arrayBuffer())
      this.result = `data:${file.type || 'application/octet-stream'};base64,${bytes.toString('base64')}`
      if (typeof this.onload === 'function') this.onload()
    }
  }
  const React = {
    Component: FakeComponent,
    Fragment: 'Fragment',
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: (value) => [value, () => {}],
    useEffect: () => {},
    useCallback: (fn) => fn,
    useMemo: (fn) => fn(),
    useRef: (value) => ({ current: value }),
    useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
  }
  const calls = []
  const fetch = async (url, init = {}) => {
    const request = { ...init, url }
    calls.push({ url, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null })
    if (url === '/api/prompt-enhancer/options') {
      return makeResponse({
        ok: true,
        defaults: { applyMode: 'preview', followSessionModel: true, modelOverride: null },
        catalog: { groups: [] },
      })
    }
    if (url === '/api/prompt-enhancer/enhance') {
      if (fetchHandler) return fetchHandler(request, calls)
      return makeResponse({ ok: true, result: makeResult() })
    }
    throw new Error('unexpected fetch ' + url)
  }
  const context = {
    window: { __ModuleLoader__: { load(loaded) { definition = loaded; factory = loaded.factory } }, __DSH_PROMPT_ENHANCER_TEST_HOOK__: true },
    navigator: { language: 'en' },
    localStorage: {
      getItem(key) { return storage.get(key) ?? null },
      setItem(key, value) { storage.set(key, value) },
    },
    fetch, console, setTimeout, clearTimeout, AbortController, DOMException, queueMicrotask, FileReader: FakeFileReader,
  }
  context.globalThis = context
  vm.createContext(context)
  vm.runInContext(CLIENT_SOURCE, context)
  assert.equal(typeof factory, 'function')
  assert.equal(definition.id, JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).name)
  const module = factory((id) => id === 'react' ? React : undefined)

  let draftSnapshot = clone(initialDraft)
  const applied = []
  const state = {
    phase: 'plain',
    draft: draftSnapshot.text,
    draftRev: 1,
    attachmentIds: attachments.map((attachment) => attachment.id),
    occurrences: (draftSnapshot.references ?? []).map((reference, index) => ({ ...reference, occurrenceId: index + 1 })),
  }
  const shell = {
    get draftSnapshot() { return draftSnapshot },
    state: { getSnapshot: () => state },
    setDraft(next) {
      if (!next || typeof next !== 'object') throw new Error('Expected a structured DraftSnapshot')
      draftSnapshot = clone(next)
      applied.push(draftSnapshot)
      state.draft = draftSnapshot.text
      state.draftRev += 1
      state.phase = 'plain'
      state.occurrences = (draftSnapshot.references ?? []).map((reference, index) => ({ ...reference, occurrenceId: index + 1 }))
    },
  }
  const conversation = { input: { for: () => shell }, resolveDraftAttachments: () => attachments }
  const registrations = []
  const ctx = {
    sessions: { scope: () => ({}) },
    get: (name) => name === 'conversation' ? conversation : undefined,
    conversation,
    effect: (callback) => { callback(); return () => {} },
    locale: { bind: () => (key) => key, register: () => () => {} },
    slots: {
      inject: (_key, callback) => callback(),
      register: (options, component) => {
        registrations.push({ ...options, component })
        return () => {}
      },
    },
  }
  module.apply(ctx)
  const api = context.window.__DSH_PROMPT_ENHANCER_TEST_API__
  assert.ok(api)
  function makeInput() {
    return { phase: state.phase, draft: state.draft, draftRev: state.draftRev, occurrences: state.occurrences, attachmentIds: state.attachmentIds }
  }
  return { api, calls, storage, shell, state, applied, makeInput, context, registrations }
}

test('preview flow, structured apply, restore, and manual-edit invalidation', async () => {
  const draft = {
    text: '/goal Compare @src/app.ts with the quoted answer',
    command: { token: '/goal ' },
    references: [{
      source: 'file', ref: 'src/app.ts', offset: 14, length: 11,
      label: 'app.ts', clipboardText: '@src/app.ts', appearance: 'file',
    }],
    quotes: [],
  }
  const enhanced = {
    text: '/goal Please carefully compare @src/app.ts with the selected answer and report every difference',
    command: { token: '/goal ' },
    references: [{
      source: 'file', ref: 'src/app.ts', offset: 32, length: 11,
      label: 'app.ts', clipboardText: '@src/app.ts', appearance: 'file',
    }],
    quotes: [],
  }
  const client = makeClient({ initialDraft: draft })
  const result = makeResult({
    enhancedDraft: enhanced, enhancedText: enhanced.text,
    meta: { ...makeResult().meta, structured: true },
  })
  const originalHandler = client.context.fetch
  client.context.fetch = async (url, init) => {
    if (url === '/api/prompt-enhancer/enhance') {
      client.calls.push({ url, method: 'POST', body: JSON.parse(init.body) })
      return makeResponse({ ok: true, result })
    }
    return originalHandler(url, init)
  }
  await client.api.startEnhancement({ sessionId: 's1', input: client.makeInput(), inputActions: null })
  await waitFor(() => client.api.storeFor('s1').getSnapshot().phase === 'preview')
  const previewState = client.api.storeFor('s1').getSnapshot()
  assert.equal(previewState.previewText, enhanced.text)
  assert.equal(previewState.result.meta.structured, true)
  const sent = client.calls.find((call) => call.url === '/api/prompt-enhancer/enhance').body
  assert.equal(sent.draft.command.token, '/goal ')
  assert.equal(sent.draft.references[0].ref, 'src/app.ts')

  await client.api.applyPreview({ sessionId: 's1', inputActions: null })
  assert.equal(client.api.storeFor('s1').getSnapshot().phase, 'applied')
  assert.equal(client.applied.length, 1)
  assert.equal(client.state.draft, enhanced.text)
  assert.equal(client.shell.draftSnapshot.command.token, '/goal ')
  assert.equal(client.shell.draftSnapshot.references[0].offset, 32)
  assert.equal(client.shell.draftSnapshot.references[0].source, 'file')

  // Manual edit invalidates the applied backup, so restore cannot overwrite newer content.
  client.shell.setDraft({ text: 'I rewrote this myself', references: [], quotes: [] })
  client.api.invalidateIfEdited('s1', client.makeInput())
  assert.equal(client.api.storeFor('s1').getSnapshot().phase, 'idle')
  assert.equal(client.api.storeFor('s1').getSnapshot().backup, null)
  const countBefore = client.applied.length
  await client.api.restoreOriginal({ sessionId: 's1', inputActions: null })
  assert.equal(client.applied.length, countBefore)
  assert.equal(client.state.draft, 'I rewrote this myself')
})

test('restore original works after apply while the applied draft is untouched', async () => {
  const client = makeClient()
  await client.api.startEnhancement({ sessionId: 's1', input: client.makeInput(), inputActions: null })
  await waitFor(() => client.api.storeFor('s1').getSnapshot().phase === 'preview')
  await client.api.applyPreview({ sessionId: 's1', inputActions: null })
  assert.equal(client.api.storeFor('s1').getSnapshot().phase, 'applied')
  await client.api.restoreOriginal({ sessionId: 's1', inputActions: null })
  assert.equal(client.api.storeFor('s1').getSnapshot().phase, 'idle')
  assert.equal(client.state.draft, 'Build the importer')
  assert.equal(client.applied.length, 2)
})

test('preview refuses to overwrite a draft changed after the snapshot', async () => {
  const pending = deferred()
  const client = makeClient({
    fetchHandler: (init) => init.url === '/api/prompt-enhancer/enhance'
      ? pending.promise
      : makeResponse({ ok: true, defaults: {}, catalog: null }),
  })
  const promise = client.api.startEnhancement({ sessionId: 's1', input: client.makeInput(), inputActions: null })
  await waitFor(() => client.calls.some((call) => call.url === '/api/prompt-enhancer/enhance'))
  client.shell.setDraft({ text: 'A completely different request', references: [], quotes: [] })
  const draftWritesBeforeResponse = client.applied.length
  pending.resolve(makeResponse({ ok: true, result: makeResult() }))
  await promise
  await waitFor(() => client.api.storeFor('s1').getSnapshot().phase === 'preview')
  await client.api.applyPreview({ sessionId: 's1', inputActions: null })
  const state = client.api.storeFor('s1').getSnapshot()
  assert.equal(state.phase, 'preview')
  assert.equal(state.notice, 'draft_changed')
  assert.equal(client.applied.length, draftWritesBeforeResponse)
  assert.equal(client.state.draft, 'A completely different request')
})

test('direct mode applies without preview and keeps restore-original', async () => {
  const directPrefs = { applyMode: 'direct', followSessionModel: true, modelOverride: null }
  const client = makeClient({ initialPrefs: directPrefs })
  await client.api.startEnhancement({ sessionId: 's1', input: client.makeInput(), inputActions: null })
  await waitFor(() => client.api.storeFor('s1').getSnapshot().phase === 'applied')
  const state = client.api.storeFor('s1').getSnapshot()
  assert.equal(state.backup.direct, true)
  assert.equal(client.state.draft, 'Please implement the importer with CSV support.')
  await client.api.restoreOriginal({ sessionId: 's1', inputActions: null })
  assert.equal(client.api.storeFor('s1').getSnapshot().phase, 'idle')
  assert.equal(client.state.draft, 'Build the importer')
})

test('clarify keeps the draft unchanged and passes the answer on the next call', async () => {
  let attempt = 0
  const client = makeClient({
    fetchHandler: (init) => {
      if (init.url !== '/api/prompt-enhancer/enhance') return makeResponse({ ok: true, defaults: {}, catalog: null })
      attempt += 1
      if (attempt === 1) {
        return makeResponse({ ok: true, result: makeResult({
          action: 'clarify', enhancedDraft: null, enhancedText: null,
          question: 'Which exporter?', options: ['CSV', 'XLSX'], changes: [], understanding: 'Clarify the exporter.',
        }) })
      }
      return makeResponse({ ok: true, result: makeResult({
        enhancedDraft: { text: 'Implement the CSV exporter now.', references: [], quotes: [] },
        enhancedText: 'Implement the CSV exporter now.', understanding: 'Implement the CSV exporter.',
      }) })
    },
  })
  await client.api.startEnhancement({ sessionId: 's1', input: client.makeInput(), inputActions: null })
  await waitFor(() => client.api.storeFor('s1').getSnapshot().phase === 'clarify')
  assert.equal(client.applied.length, 0)
  assert.equal(client.state.draft, 'Build the importer')
  const state = client.api.storeFor('s1').getSnapshot()
  await client.api.startEnhancement({
    sessionId: 's1', input: client.makeInput(), inputActions: null, snapshotOverride: state.originalSnapshot,
    clarification: { question: state.result.question, answer: 'CSV' },
  })
  await waitFor(() => client.api.storeFor('s1').getSnapshot().phase === 'preview')
  const calls = client.calls.filter((call) => call.url === '/api/prompt-enhancer/enhance')
  assert.equal(calls.length, 2)
  assert.deepEqual(calls[1].body.clarification, { question: 'Which exporter?', answer: 'CSV' })
  assert.equal(client.applied.length, 0)
  assert.equal(client.state.draft, 'Build the importer')
})

test('cancel aborts the in-flight fetch and leaves the draft and state idle', async () => {
  const client = makeClient({
    fetchHandler: (init, calls) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true })
    }),
  })
  const pending = client.api.startEnhancement({ sessionId: 's1', input: client.makeInput(), inputActions: null })
  await waitFor(() => client.api.storeFor('s1').getSnapshot().phase === 'loading')
  client.api.cancelRequest('s1')
  await pending
  assert.equal(client.api.storeFor('s1').getSnapshot().phase, 'idle')
  assert.equal(client.applied.length, 0)
  assert.equal(client.state.draft, 'Build the importer')
})

test('a stale response from an earlier request cannot replace or apply to a newer request', async () => {
  const first = deferred()
  let request = 0
  const client = makeClient({
    fetchHandler: (init) => {
      if (init.url !== '/api/prompt-enhancer/enhance') return makeResponse({ ok: true, defaults: {}, catalog: null })
      request += 1
      if (request === 1) return first.promise
      return makeResponse({ ok: true, result: makeResult({
        enhancedDraft: { text: 'SECOND RESULT', references: [], quotes: [] }, enhancedText: 'SECOND RESULT',
      }) })
    },
  })
  const firstRun = client.api.startEnhancement({ sessionId: 's1', input: client.makeInput(), inputActions: null })
  await waitFor(() => request === 1)
  // The first fetch deliberately ignores its signal and settles only after the second request.
  client.api.cancelRequest('s1')
  const secondRun = client.api.startEnhancement({ sessionId: 's1', input: client.makeInput(), inputActions: null })
  await waitFor(() => client.api.storeFor('s1').getSnapshot().phase === 'preview')
  first.resolve(makeResponse({ ok: true, result: makeResult({
    enhancedDraft: { text: 'STALE FIRST RESULT', references: [], quotes: [] }, enhancedText: 'STALE FIRST RESULT',
  }) }))
  await Promise.all([firstRun, secondRun])
  await new Promise((resolve) => setTimeout(resolve, 10))
  const state = client.api.storeFor('s1').getSnapshot()
  assert.equal(state.previewText, 'SECOND RESULT')
  await client.api.applyPreview({ sessionId: 's1', inputActions: null })
  assert.equal(client.state.draft, 'SECOND RESULT')
})

test('plain-draft preview editing applies only the user-reviewed text', async () => {
  const client = makeClient()
  await client.api.startEnhancement({ sessionId: 's1', input: client.makeInput(), inputActions: null })
  await waitFor(() => client.api.storeFor('s1').getSnapshot().phase === 'preview')
  const store = client.api.storeFor('s1')
  store.update({ ...store.getSnapshot(), previewText: 'My edited enhanced prompt', previewEdited: true })
  await client.api.applyPreview({ sessionId: 's1', inputActions: null })
  assert.equal(client.state.draft, 'My edited enhanced prompt')
})

test('settings can switch to direct mode and dedicated model preferences are sent', async () => {
  const client = makeClient()
  client.api.globalPrefs.save({
    applyMode: 'direct', followSessionModel: false,
    modelOverride: { provider: 'fast-provider', model: 'fast-model', reasoningEffort: 'low' },
  })
  assert.deepEqual(JSON.parse(JSON.stringify(client.api.effectivePrefs(client.api.globalPrefs.getSnapshot()).modelOverride)), {
    provider: 'fast-provider', model: 'fast-model', reasoningEffort: 'low',
  })
  await client.api.startEnhancement({ sessionId: 's1', input: client.makeInput(), inputActions: null })
  await waitFor(() => client.api.storeFor('s1').getSnapshot().phase === 'applied')
  const sent = client.calls.find((call) => call.url === '/api/prompt-enhancer/enhance').body
  assert.deepEqual(sent.preferences, {
    followSessionModel: false,
    modelOverride: { provider: 'fast-provider', model: 'fast-model', reasoningEffort: 'low' },
  })
  assert.equal(client.state.draft, 'Please implement the importer with CSV support.')
})

test('attachment metadata, text excerpt, and image bytes are collected without removing attachments', async () => {
  const textFile = new File(['Use commas as delimiters.\nKeep headers.'], 'notes.txt', { type: 'text/plain' })
  const imageFile = new File([new Uint8Array([137, 80, 78, 71])], 'pixel.png', { type: 'image/png' })
  const attachments = [
    { id: 'att-text', kind: 'file', file: textFile },
    { id: 'att-image', kind: 'image', file: imageFile },
  ]
  const client = makeClient({ initialDraft: { text: 'Summarize the attachment', references: [], quotes: [] }, attachments })
  await client.api.startEnhancement({ sessionId: 's1', input: client.makeInput(), inputActions: null })
  await waitFor(() => client.api.storeFor('s1').getSnapshot().phase === 'preview')
  const sent = client.calls.find((call) => call.url === '/api/prompt-enhancer/enhance').body
  assert.equal(sent.attachments.length, 2)
  assert.equal(sent.attachments[0].kind, 'file')
  assert.equal(sent.attachments[0].name, 'notes.txt')
  assert.match(sent.attachments[0].textExcerpt, /Use commas as delimiters/)
  assert.equal(sent.attachments[0].textTruncated, false)
  assert.equal(sent.attachments[1].kind, 'image')
  assert.equal(sent.attachments[1].mediaType, 'image/png')
  assert.equal(sent.attachments[1].data, Buffer.from([137, 80, 78, 71]).toString('base64'))
  await client.api.applyPreview({ sessionId: 's1', inputActions: null })
  assert.deepEqual(client.state.attachmentIds, ['att-text', 'att-image'])
  assert.equal(client.state.draft, 'Please implement the importer with CSV support.')
})

test('attachment changes block stale direct apply and invalidate restore', async () => {
  const pending = deferred()
  let calls = 0
  const directPrefs = { applyMode: 'direct', followSessionModel: true, modelOverride: null }
  const client = makeClient({
    initialPrefs: directPrefs,
    initialDraft: { text: 'Summarize the attached note', references: [], quotes: [] },
    attachments: [{ id: 'att-1', kind: 'file', file: new File(['first note'], 'first.txt', { type: 'text/plain' }) }],
    fetchHandler: (init) => {
      if (init.url !== '/api/prompt-enhancer/enhance') return makeResponse({ ok: true, defaults: {}, catalog: null })
      calls += 1
      if (calls === 1) return pending.promise
      return makeResponse({ ok: true, result: makeResult({
        enhancedDraft: { text: 'A safe rewritten prompt.', references: [], quotes: [] }, enhancedText: 'A safe rewritten prompt.',
      }) })
    },
  })
  const firstRun = client.api.startEnhancement({ sessionId: 's1', input: client.makeInput(), inputActions: null })
  await waitFor(() => calls === 1)
  client.state.attachmentIds = ['att-2']
  pending.resolve(makeResponse({ ok: true, result: makeResult() }))
  await firstRun
  let state = client.api.storeFor('s1').getSnapshot()
  assert.equal(state.phase, 'preview')
  assert.equal(state.notice, 'draft_changed')
  assert.equal(client.applied.length, 0)
  assert.equal(client.state.draft, 'Summarize the attached note')
  await client.api.applyPreview({ sessionId: 's1', inputActions: null })
  assert.equal(client.applied.length, 0)
  assert.equal(client.api.storeFor('s1').getSnapshot().notice, 'draft_changed')

  // Start a clean preview-only request, apply it, then change attachments: restore must be retired.
  const second = makeClient({
    initialDraft: { text: 'Summarize the attached note', references: [], quotes: [] },
    attachments: [{ id: 'att-1', kind: 'file', file: new File(['first note'], 'first.txt', { type: 'text/plain' }) }],
  })
  await second.api.startEnhancement({ sessionId: 's1', input: second.makeInput(), inputActions: null })
  await waitFor(() => second.api.storeFor('s1').getSnapshot().phase === 'preview')
  await second.api.applyPreview({ sessionId: 's1', inputActions: null })
  assert.equal(second.api.storeFor('s1').getSnapshot().phase, 'applied')
  second.state.attachmentIds = ['att-2']
  second.api.invalidateIfEdited('s1', second.makeInput())
  state = second.api.storeFor('s1').getSnapshot()
  assert.equal(state.phase, 'idle')
  assert.equal(state.backup, null)
  const writesBeforeRestore = second.applied.length
  await second.api.restoreOriginal({ sessionId: 's1', inputActions: null })
  assert.equal(second.applied.length, writesBeforeRestore)
})

test('retry after a failed clarification preserves the user answer', async () => {
  let attempt = 0
  const client = makeClient({
    fetchHandler: (init) => {
      if (init.url !== '/api/prompt-enhancer/enhance') return makeResponse({ ok: true, defaults: {}, catalog: null })
      attempt += 1
      if (attempt === 1) {
        return makeResponse({ ok: true, result: makeResult({
          action: 'clarify', enhancedDraft: null, enhancedText: null,
          question: 'Which exporter?', options: ['CSV'], understanding: 'Clarify the exporter.',
        }) })
      }
      if (attempt === 2) {
        return makeResponse({ ok: false, error: { code: 'llm_error', message: 'temporary failure' } }, 502)
      }
      return makeResponse({ ok: true, result: makeResult({
        enhancedDraft: { text: 'Implement the CSV exporter now.', references: [], quotes: [] },
        enhancedText: 'Implement the CSV exporter now.', understanding: 'Implement the CSV exporter.',
      }) })
    },
  })
  await client.api.startEnhancement({ sessionId: 's1', input: client.makeInput(), inputActions: null })
  await waitFor(() => client.api.storeFor('s1').getSnapshot().phase === 'clarify')
  const clarifyState = client.api.storeFor('s1').getSnapshot()
  await client.api.startEnhancement({
    sessionId: 's1', input: client.makeInput(), inputActions: null, snapshotOverride: clarifyState.originalSnapshot,
    clarification: { question: 'Which exporter?', answer: 'CSV' },
    expectedAttachmentKey: clarifyState.originalAttachmentKey,
  })
  await waitFor(() => client.api.storeFor('s1').getSnapshot().phase === 'error')
  let state = client.api.storeFor('s1').getSnapshot()
  assert.deepEqual(state.pendingClarification, { question: 'Which exporter?', answer: 'CSV' })
  client.api.retryRequest({ sessionId: 's1', input: client.makeInput(), inputActions: null })
  await waitFor(() => client.api.storeFor('s1').getSnapshot().phase === 'preview')
  const calls = client.calls.filter((call) => call.url === '/api/prompt-enhancer/enhance')
  assert.equal(calls.length, 3)
  assert.deepEqual(calls[2].body.clarification, { question: 'Which exporter?', answer: 'CSV' })
  state = client.api.storeFor('s1').getSnapshot()
  assert.equal(state.pendingClarification, null)
  assert.equal(state.previewText, 'Implement the CSV exporter now.')
})

test('settings are contributed as a dedicated plugin page and no composer gear is mounted', () => {
  const client = makeClient()
  const names = client.registrations.map((entry) => entry.name).sort()
  assert.deepEqual(names, ['conversation.input.dock', 'conversation.input.right', 'settings.section', 'settings.section.icon'])

  const section = client.registrations.find((entry) => entry.name === 'settings.section')
  assert.equal(section.id, 'prompt-enhancer')
  assert.equal(section.order, 30)
  assert.equal(section.locale, 'prompt-enhancer')
  assert.equal(section.label(), 'settings.title')
  assert.equal(typeof section.component, 'function')

  const icon = client.registrations.find((entry) => entry.name === 'settings.section.icon')
  assert.equal(icon.id, section.id)
  assert.equal(icon.inline, true)
  assert.equal(typeof icon.component, 'function')

  // The page can mount without the composer (for example from the Plugins page), so it owns its styles.
  const pageSource = CLIENT_SOURCE.slice(
    CLIENT_SOURCE.indexOf('function EnhancerSettingsPage'),
    CLIENT_SOURCE.indexOf('function PromptEnhanceDock'),
  )
  assert.equal((pageSource.match(/styleNode\(\)/g) ?? []).length, 2)

  // The composer contribution is only the sparkle trigger; the settings navigation is owned by DSH.
  assert.ok(!CLIENT_SOURCE.includes('action.settings'))
  assert.ok(!CLIENT_SOURCE.includes('settingsOpen'))
  assert.ok(!CLIENT_SOURCE.includes('openSettings'))
  assert.ok(!CLIENT_SOURCE.includes('提示词增强设置'))
})
