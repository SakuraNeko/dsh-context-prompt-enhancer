import test from 'node:test'
import assert from 'node:assert/strict'
import { EnhancerError } from '../lib/core.js'
import { runEnhancement } from '../lib/engine.js'

function output(overrides = {}) {
  return JSON.stringify({
    action: 'rewrite',
    enhanced_prompt: 'Please compare src/app.ts with the quoted answer and report the differences.',
    understanding: 'Compare the file with the quoted answer.',
    context_notes: [],
    changes: ['Made the comparison explicit.'],
    assumptions: [],
    question: null,
    options: [],
    ...overrides,
  })
}

function makeSession({ messages = [], cwd = 'C:/work/demo' } = {}) {
  return {
    id: 'session-1',
    header: { id: 'session-1', cwd, createdAt: 100 },
    deriveMessages: () => messages,
    requestContext: () => ({ provider: 'session-provider', model: 'session-model' }),
  }
}

function makeCtx({
  session = makeSession(),
  outputs = [output()],
  sessionQuery,
  selection = { provider: 'session-provider', model: 'session-model' },
  messagesSeen = [],
  prepareCalls = [],
  llmCalls = [],
  attachments,
  inputModalities = ['text', 'image'],
} = {}) {
  let outputIndex = 0
  const services = new Map()
  services.set('sessions', { get: (id) => id === session.id ? session : undefined })
  services.set('agents', { get: (id) => id === session.id ? { model: { current: () => selection } } : undefined })
  services.set('llm', {
    prepareCall: async (config) => {
      prepareCalls.push(config)
      return {
        config,
        inputModalities,
        stream(options) {
          llmCalls.push(options)
          if (options.messages?.[0]?.content?.[0]?.text !== undefined) {
            try { messagesSeen.push(JSON.parse(options.messages[0].content[0].text)) } catch { /* repair payload not JSON */ }
          }
          const raw = outputs[Math.min(outputIndex, outputs.length - 1)]
          outputIndex += 1
          return (async function* () {
            yield { type: 'text-delta', index: 0, text: raw.slice(0, 5) }
            yield { type: 'text-delta', index: 0, text: raw.slice(5) }
            yield { type: 'finish', reason: { kind: 'stop' } }
          })()
        },
      }
    },
  })
  if (sessionQuery !== undefined) services.set('sessionQuery', sessionQuery)
  if (attachments !== undefined) services.set('attachments', attachments)
  return { get: (key) => services.get(key) }
}

function request(overrides = {}) {
  return {
    sessionId: 'session-1',
    draft: { text: 'Compare @src/app.ts please', references: [] },
    attachments: [],
    preferences: { followSessionModel: true, modelOverride: null },
    clarification: null,
    ...overrides,
  }
}

test('uses current session model and visible history, rejects hidden/assistant-as-user leakage', async () => {
  const session = makeSession({
    messages: [
      { role: 'system', content: [{ type: 'text', text: 'SECRET SYSTEM' }] },
      { role: 'developer', content: [{ type: 'text', text: 'SECRET DEVELOPER' }] },
      { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'Build the importer' }] },
      { role: 'user', source: { kind: 'agent-inject' }, content: [{ type: 'text', text: 'injected notice' }] },
      { role: 'assistant', content: [{ type: 'reasoning', text: 'hidden reasoning' }, { type: 'text', text: 'Which importer?' }] },
    ],
  })
  const messagesSeen = []
  const prepareCalls = []
  const ctx = makeCtx({ session, messagesSeen, prepareCalls })
  const result = await runEnhancement({
    ctx,
    request: request({ draft: { text: 'Use the same importer as before', references: [] } }),
    config: {},
    now: () => 1000,
  })
  assert.equal(result.action, 'rewrite')
  assert.equal(prepareCalls[0].provider, 'session-provider')
  assert.equal(prepareCalls[0].model, 'session-model')
  const seen = messagesSeen[0]
  assert.equal(seen.conversation.mode, 'current_session')
  assert.deepEqual(seen.conversation.visible_history, [
    { role: 'user', text: 'Build the importer' },
    { role: 'assistant', text: 'Which importer?' },
  ])
  assert.equal(JSON.stringify(seen).includes('SECRET'), false)
  assert.equal(JSON.stringify(seen).includes('hidden reasoning'), false)
  assert.equal(seen.conversation.workspace_history.length, 0)
})

test('uses all workspace history only for new sessions and never calls it for existing ones', async () => {
  const workspaceCalls = []
  const sessionQuery = {
    searchSessions: async (req, exec) => {
      workspaceCalls.push({ method: 'search', req, exec })
      return { items: [{
        header: { id: 'old-1', cwd: 'C:/work/demo', createdAt: 50, origin: undefined },
        bestMatch: { snippet: 'Earlier user asked about an importer' },
      }] }
    },
    filterSessions: async () => [
      { header: { id: 'old-1', cwd: 'C:/work/demo', createdAt: 50 } },
      { header: { id: 'old-2', cwd: 'C:/work/demo', createdAt: 60 } },
      { header: { id: 'subagent-1', cwd: 'C:/work/demo', createdAt: 70, origin: 'subagent' } },
      { header: { id: 'other-cwd', cwd: 'C:/other', createdAt: 80 } },
    ],
    readSurface: async (id) => ({
      events: id === 'old-1'
        ? [
          { type: 'user/message', data: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'Build an importer for CSV files' }] } },
          { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: 'Use the existing CSV parser' }] } } },
        ]
        : [],
    }),
  }
  const messagesSeen = []
  const ctx = makeCtx({ session: makeSession({ messages: [] }), sessionQuery, messagesSeen })
  await runEnhancement({
    ctx,
    request: request({ draft: { text: 'Continue the importer from before', references: [] } }),
    config: {},
  })
  assert.equal(workspaceCalls[0].method, 'search')
  assert.deepEqual(workspaceCalls[0].req.sessionFilters, [{ kind: 'cwd', values: ['C:/work/demo'] }])
  const seen = messagesSeen[0]
  assert.equal(seen.conversation.mode, 'workspace_search')
  assert.equal(seen.conversation.workspace_history.length, 1)
  assert.equal(seen.conversation.workspace_history[0].messages[0].text, 'Build an importer for CSV files')

  // Existing user content blocks workspace retrieval even when a query service is present.
  const existingCtx = makeCtx({
    session: makeSession({ messages: [{ role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'Existing prompt' }] }] }),
    sessionQuery: { searchSessions: async () => { throw new Error('must not search') } },
    messagesSeen: [],
  })
  await runEnhancement({ ctx: existingCtx, request: request(), config: {} })
})

test('dedicated model override and reasoning effort go to prepareCall', async () => {
  const prepareCalls = []
  const ctx = makeCtx({ prepareCalls })
  await runEnhancement({
    ctx,
    request: request({
      preferences: { followSessionModel: false, modelOverride: { provider: 'fast-provider', model: 'fast-model', reasoningEffort: 'low' } },
    }),
    config: {},
  })
  assert.deepEqual(prepareCalls[0], { provider: 'fast-provider', model: 'fast-model', maxTokens: 4096, reasoningEffort: 'low' })
})

test('repairs one malformed model response but never applies a second malformed response', async () => {
  const messagesSeen = []
  const ctx = makeCtx({ outputs: ['not json', output()], messagesSeen })
  const result = await runEnhancement({ ctx, request: request(), config: {} })
  assert.equal(result.meta.repaired, true)
  assert.equal(result.action, 'rewrite')

  const failing = makeCtx({ outputs: ['not json', 'still not json'] })
  await assert.rejects(
    runEnhancement({ ctx: failing, request: request(), config: {} }),
    (error) => error instanceof EnhancerError && error.code === 'invalid_model_output',
  )
})

test('file text excerpts are passed as data and image pixels stay conservative', async () => {
  const messagesSeen = []
  const ctx = makeCtx({ messagesSeen })
  await runEnhancement({
    ctx,
    request: request({
      attachments: [
        { kind: 'file', name: 'spec.txt', mediaType: 'text/plain', size: 12, textExcerpt: 'Accept CSV only' },
        { kind: 'image', name: 'screen.png', mediaType: 'image/png', size: 100, data: 'aGVsbG8=' },
      ],
    }),
    config: {},
  })
  const seen = messagesSeen[0]
  assert.equal(seen.attachments[0].text_excerpt, 'Accept CSV only')
  assert.equal(seen.attachments[1].visible_to_model, false)
  assert.equal(seen.image_pixels_available, false)
  const result = await runEnhancement({
    ctx, request: request({
      attachments: [
        { kind: 'file', name: 'spec.txt', mediaType: 'text/plain', size: 12, textExcerpt: 'Accept CSV only' },
        { kind: 'image', name: 'screen.png', mediaType: 'image/png', size: 100, data: 'aGVsbG8=' },
      ],
    }), config: {},
  })
  assert.equal(result.meta.attachmentCount, 2)
  assert.equal(result.meta.extractedTextCount, 1)
  assert.equal(result.meta.imagesIncluded, 0)
  assert.equal(result.meta.metadataOnlyCount, 1)
})

test('clarification is forwarded and clarify results never contain a draft to apply', async () => {
  const messagesSeen = []
  const ctx = makeCtx({
    messagesSeen,
    outputs: [output({
      action: 'clarify', enhanced_prompt: '', question: 'What should be compared?', options: ['The preview', 'The file'], changes: [],
    })],
  })
  const result = await runEnhancement({
    ctx,
    request: request({
      draft: { text: 'Compare it with the other one', references: [] },
      clarification: { question: 'Which two items?', answer: 'Before and after screenshots' },
    }),
    config: {},
  })
  assert.deepEqual(messagesSeen[0].clarification, { question: 'Which two items?', answer: 'Before and after screenshots' })
  assert.equal(result.action, 'clarify')
  assert.equal(result.enhancedDraft, null)
  assert.equal(result.question, 'What should be compared?')
})

test('cancellation stops the call and reports a cancelled error', async () => {
  const controller = new AbortController()
  const session = makeSession()
  const ctx = makeCtx({ session })
  // Replace stream with one that aborts mid-flight.
  const original = ctx.get('llm').prepareCall
  ctx.get('llm').prepareCall = async (config) => {
    const prepared = await original(config)
    return {
      ...prepared,
      stream(options) {
        return (async function* () {
          controller.abort()
          if (options.signal.aborted) throw new DOMException('Aborted', 'AbortError')
          yield { type: 'finish', reason: { kind: 'stop' } }
        })()
      },
    }
  }
  await assert.rejects(
    runEnhancement({ ctx, request: request(), signal: controller.signal, config: {} }),
    (error) => error instanceof EnhancerError && error.code === 'cancelled',
  )
})

test('image attachments are admitted only for image-capable models', async () => {
  const saved = []
  const llmCalls = []
  const store = {
    saveImage: async (input) => {
      saved.push(input)
      return { attachmentId: 'img-1', mediaType: input.mediaType, bytes: input.data.length, width: 1, height: 1, ...(input.name ? { name: input.name } : {}) }
    },
  }
  const attachment = { kind: 'image', name: 'screen.png', mediaType: 'image/png', size: 4, data: Buffer.from([1, 2, 3, 4]).toString('base64') }
  const contextWithVision = makeCtx({ llmCalls, attachments: store, inputModalities: ['text', 'image'] })
  await runEnhancement({
    ctx: contextWithVision,
    request: request({ draft: { text: 'Explain this screenshot', references: [] }, attachments: [attachment] }),
    config: {},
  })
  assert.equal(saved.length, 1)
  assert.equal(saved[0].mediaType, 'image/png')
  assert.equal(saved[0].name, 'screen.png')
  assert.deepEqual([...saved[0].data], [1, 2, 3, 4])
  const visionContent = llmCalls[0].messages[0].content
  assert.equal(visionContent[0].type, 'text')
  assert.deepEqual(visionContent[1], {
    type: 'image',
    attachment: { attachmentId: 'img-1', mediaType: 'image/png', bytes: 4, width: 1, height: 1, name: 'screen.png' },
  })
  const visionPayload = JSON.parse(visionContent[0].text)
  assert.equal(visionPayload.image_pixels_available, true)
  assert.equal(visionPayload.attachments[0].visible_to_model, true)

  const savedForTextOnly = []
  const textOnlyCalls = []
  const textOnly = makeCtx({
    llmCalls: textOnlyCalls,
    attachments: { saveImage: async (input) => { savedForTextOnly.push(input); throw new Error('must not save') } },
    inputModalities: ['text'],
  })
  await runEnhancement({
    ctx: textOnly,
    request: request({ draft: { text: 'Explain this screenshot', references: [] }, attachments: [attachment] }),
    config: {},
  })
  assert.equal(savedForTextOnly.length, 0)
  assert.equal(textOnlyCalls[0].messages[0].content.length, 1)
  const textOnlyPayload = JSON.parse(textOnlyCalls[0].messages[0].content[0].text)
  assert.equal(textOnlyPayload.image_pixels_available, false)
  assert.equal(textOnlyPayload.attachments[0].visible_to_model, false)
})
