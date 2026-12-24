/** Host-side orchestration for one context-aware prompt enhancement request. */
import {
  DEFAULT_LIMITS,
  EnhancerError,
  buildModelMessages,
  createRepairMessage,
  draftKey,
  isPlainObject,
  normalizeDraftSnapshot,
  stripProtectedForSearch,
  tokenizeDraft,
  validateModelResult,
} from './core.js'
import { collectCurrentHistory, collectWorkspaceHistory } from './context.js'
import { ENHANCER_SYSTEM_PROMPT } from './prompt.js'

const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])

function expectString(value, name, { nonEmpty = false, max = 4096 } = {}) {
  if (typeof value !== 'string') throw new EnhancerError('invalid_request', `${name} must be a string`, { status: 400 })
  if (nonEmpty && value.trim() === '') throw new EnhancerError('invalid_request', `${name} must not be empty`, { status: 400 })
  if (value.length > max) throw new EnhancerError('invalid_request', `${name} is too long`, { status: 400 })
  return value
}

function normalizeClarification(value) {
  if (value === undefined || value === null) return null
  if (!isPlainObject(value)) throw new EnhancerError('invalid_request', 'clarification must be an object or null', { status: 400 })
  const question = expectString(value.question, 'clarification.question', { nonEmpty: true, max: 1200 })
  const answer = expectString(value.answer, 'clarification.answer', { nonEmpty: true, max: 4000 })
  return { question: question.trim(), answer: answer.trim() }
}

function normalizePreferences(value) {
  const source = isPlainObject(value) ? value : {}
  const followSessionModel = source.followSessionModel !== false
  let modelOverride = null
  if (source.modelOverride !== undefined && source.modelOverride !== null) {
    if (!isPlainObject(source.modelOverride)) {
      throw new EnhancerError('invalid_request', 'modelOverride must be an object or null', { status: 400 })
    }
    const provider = expectString(source.modelOverride.provider, 'modelOverride.provider', { nonEmpty: true, max: 256 }).trim()
    const model = expectString(source.modelOverride.model, 'modelOverride.model', { nonEmpty: true, max: 256 }).trim()
    let reasoningEffort
    if (source.modelOverride.reasoningEffort !== undefined && source.modelOverride.reasoningEffort !== null && source.modelOverride.reasoningEffort !== '') {
      reasoningEffort = expectString(source.modelOverride.reasoningEffort, 'modelOverride.reasoningEffort', { max: 128 }).trim()
    }
    modelOverride = { provider, model, ...(reasoningEffort === undefined ? {} : { reasoningEffort }) }
  }
  return { followSessionModel, modelOverride }
}

function normalizeAttachments(value, limits) {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw new EnhancerError('invalid_request', 'attachments must be an array', { status: 400 })
  if (value.length > 12) throw new EnhancerError('invalid_request', 'Too many attachments', { status: 400 })
  const result = []
  let usedText = 0
  for (let index = 0; index < value.length; index += 1) {
    const item = value[index]
    if (!isPlainObject(item)) throw new EnhancerError('invalid_request', 'Each attachment must be an object', { status: 400 })
    const kind = item.kind === 'image' ? 'image' : 'file'
    const name = typeof item.name === 'string' ? item.name.slice(0, 256) : kind
    const mediaType = typeof item.mediaType === 'string' ? item.mediaType.slice(0, 128) : ''
    const size = Number.isFinite(item.size) && item.size >= 0 ? item.size : null
    if (kind === 'file') {
      const remaining = Math.max(0, limits.maxAttachmentTextChars - usedText)
      const excerpt = typeof item.textExcerpt === 'string' && remaining > 0 ? item.textExcerpt.slice(0, remaining) : null
      if (excerpt !== null) usedText += excerpt.length
      result.push({
        kind, name, mediaType, size,
        textExcerpt: excerpt,
        textTruncated: item.textTruncated === true || (typeof item.textExcerpt === 'string' && item.textExcerpt.length > (excerpt?.length ?? 0)),
      })
    } else {
      if (item.data !== undefined && typeof item.data !== 'string') {
        throw new EnhancerError('invalid_request', 'Image attachment data must be base64 text', { status: 400 })
      }
      result.push({
        kind, name, mediaType, size,
        data: typeof item.data === 'string' ? item.data : null,
        includePixels: false,
      })
    }
  }
  return result
}

export function normalizeEnhanceRequest(payload, limits = DEFAULT_LIMITS, config = {}) {
  if (!isPlainObject(payload)) throw new EnhancerError('invalid_request', 'Request body must be an object', { status: 400 })
  const sessionId = expectString(payload.sessionId, 'sessionId', { nonEmpty: true, max: 512 }).trim()
  const snapshot = normalizeDraftSnapshot(payload.draft)
  if (snapshot.text.trim() === '') throw new EnhancerError('empty_draft', 'Write a prompt before enhancing', { status: 400 })
  if (snapshot.text.length > limits.maxDraftChars) {
    throw new EnhancerError('draft_too_long', `The draft exceeds ${limits.maxDraftChars} characters`, { status: 400 })
  }
  const fallbackPreferences = {
    followSessionModel: config.followSessionModel !== false,
    modelOverride: config.modelOverride ?? null,
  }
  const preferences = normalizePreferences(payload.preferences === undefined ? fallbackPreferences : payload.preferences)
  if (!preferences.followSessionModel && preferences.modelOverride === null) {
    throw new EnhancerError('model_unavailable', 'Choose a dedicated model or switch back to the current session model', { status: 400 })
  }
  return {
    sessionId,
    snapshot,
    attachments: normalizeAttachments(payload.attachments, limits),
    preferences,
    clarification: normalizeClarification(payload.clarification),
  }
}

function assertNotAborted(signal) {
  if (signal?.aborted) throw new EnhancerError('cancelled', 'Request cancelled', { status: 499 })
}

function resolveModelRoute(ctx, sessionId, preferences) {
  if (!preferences.followSessionModel) {
    const override = preferences.modelOverride
    return {
      provider: override.provider,
      model: override.model,
      ...(override.reasoningEffort === undefined ? {} : { reasoningEffort: override.reasoningEffort }),
    }
  }
  const agent = ctx.get('agents')?.get(sessionId)
  let selection = agent?.model?.current?.()
  if (selection?.provider === undefined || selection?.model === undefined) {
    const session = ctx.get('sessions')?.get(sessionId)
    try {
      const context = session?.requestContext?.()
      if (context?.provider !== undefined && context?.model !== undefined) {
        selection = { provider: context.provider, model: context.model }
      }
    } catch {
      selection = undefined
    }
  }
  if (selection?.provider === undefined || selection?.model === undefined) {
    try {
      selection = ctx.get('agentDefaultModel')?.currentSelection?.()
    } catch {
      selection = undefined
    }
  }
  if (selection?.provider === undefined || selection?.model === undefined) {
    throw new EnhancerError('model_unavailable', 'No model is selected for this session', { status: 400 })
  }
  return { provider: selection.provider, model: selection.model }
}

async function prepareModel(ctx, route, config, signal) {
  const llm = ctx.get('llm')
  if (llm === undefined || llm === null || typeof llm.prepareCall !== 'function') {
    throw new EnhancerError('llm_unavailable', 'The Harness LLM service is unavailable', { status: 503 })
  }
  const maxTokens = Number.isSafeInteger(config.maxOutputTokens) && config.maxOutputTokens > 0
    ? config.maxOutputTokens
    : 4096
  const callConfig = {
    provider: route.provider,
    model: route.model,
    maxTokens,
    ...(route.reasoningEffort === undefined ? {} : { reasoningEffort: route.reasoningEffort }),
  }
  try {
    return await llm.prepareCall(callConfig, signal)
  } catch (error) {
    if (signal?.aborted) throw new EnhancerError('cancelled', 'Request cancelled', { status: 499, cause: error })
    throw new EnhancerError(
      'model_unavailable',
      `Cannot use model ${route.provider}/${route.model}: ${error instanceof Error ? error.message : String(error)}`,
      { status: 400, cause: error },
    )
  }
}

async function attachImages(ctx, attachments, canReadImages, signal) {
  const imageBlocks = []
  if (!canReadImages) return imageBlocks
  const store = ctx.get('attachments')
  if (store === undefined || store === null || typeof store.saveImage !== 'function') return imageBlocks
  for (const attachment of attachments) {
    if (attachment.kind !== 'image' || attachment.data === null || !ALLOWED_IMAGE_TYPES.has(attachment.mediaType)) continue
    assertNotAborted(signal)
    let bytes
    try {
      bytes = Buffer.from(attachment.data, 'base64')
    } catch {
      continue
    }
    if (bytes.length === 0) continue
    try {
      const ref = await store.saveImage({
        data: new Uint8Array(bytes),
        mediaType: attachment.mediaType,
        ...(attachment.name === '' ? {} : { name: attachment.name }),
      })
      imageBlocks.push({ type: 'image', attachment: ref })
      attachment.includePixels = true
    } catch {
      attachment.includePixels = false
    }
  }
  return imageBlocks
}

function streamCollector() {
  let text = ''
  const finishedBlocks = new Map()
  let finish
  return {
    push(chunk) {
      if (chunk === null || typeof chunk !== 'object') return
      if (chunk.type === 'text-delta' && typeof chunk.text === 'string') text += chunk.text
      else if (chunk.type === 'block-end' && chunk.block?.type === 'text' && typeof chunk.block.text === 'string') {
        finishedBlocks.set(chunk.index, chunk.block.text)
      } else if (chunk.type === 'finish') finish = chunk.reason
    },
    text() {
      if (text.trim() !== '') return text
      return [...finishedBlocks.entries()].sort((left, right) => left[0] - right[0]).map((entry) => entry[1]).join('')
    },
    finish: () => finish,
  }
}

function classifyFinish(finish) {
  if (finish === undefined || finish === null) return
  if (finish.kind === 'error' || finish.kind === 'aborted') {
    throw new EnhancerError('llm_error', finish.failure?.message || 'Model request failed', { status: 502 })
  }
  if (finish.kind === 'max-tokens') {
    throw new EnhancerError('invalid_model_output', 'Model output hit the token limit before completing its JSON response')
  }
}

async function performModelCall(ctx, prepared, route, config, messages, signal, sessionId) {
  assertNotAborted(signal)
  const collector = streamCollector()
  try {
    const options = {
      ...prepared.config,
      messages,
      system: ENHANCER_SYSTEM_PROMPT,
      signal,
      sessionId,
    }
    for await (const chunk of prepared.stream(options)) {
      assertNotAborted(signal)
      collector.push(chunk)
    }
    assertNotAborted(signal)
    classifyFinish(collector.finish())
    return collector.text()
  } catch (error) {
    if (signal?.aborted) throw new EnhancerError('cancelled', 'Request cancelled', { status: 499, cause: error })
    if (error instanceof EnhancerError) throw error
    throw new EnhancerError('llm_error', error instanceof Error ? error.message : 'Model request failed', { status: 502, cause: error })
  }
}

function timeoutSignal(signal, timeoutMs) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  timer.unref?.()
  const combined = signal === undefined ? controller.signal : AbortSignal.any([signal, controller.signal])
  return {
    signal: combined,
    timedOut: () => controller.signal.aborted && signal?.aborted !== true,
    dispose: () => clearTimeout(timer),
  }
}

/**
 * Execute one enhancement. All visible context is derived from the session log or the
 * same-workspace query facade; the draft is naturally included as the requested rewrite target.
 */
export async function runEnhancement({ ctx, request, signal, config = {}, limits = DEFAULT_LIMITS, now = Date.now }) {
  const startedAt = now()
  assertNotAborted(signal)
  const normalized = normalizeEnhanceRequest(request, limits, config)

  const sessions = ctx.get('sessions')
  const session = sessions?.get?.(normalized.sessionId)
  if (session === undefined || session === null) {
    throw new EnhancerError('session_unavailable', 'The session is no longer available', { status: 404 })
  }

  const route = resolveModelRoute(ctx, normalized.sessionId, normalized.preferences)
  const timeoutMs = Number.isSafeInteger(config.timeoutMs) && config.timeoutMs >= 5000
    ? config.timeoutMs
    : 120_000
  const deadline = timeoutSignal(signal, timeoutMs)
  try {
    assertNotAborted(deadline.signal)
    const prepared = await prepareModel(ctx, route, config, deadline.signal)
    const tokenInfo = tokenizeDraft(normalized.snapshot)

    const currentHistory = collectCurrentHistory(session, limits)
    let historyMode = 'none'
    let workspaceHistory = []
    let workspaceCandidates = 0
    if (currentHistory.humanUserCount > 0) {
      historyMode = 'current_session'
    } else {
      const queryText = stripProtectedForSearch(tokenInfo.template, tokenInfo.tokens)
      const workspace = await collectWorkspaceHistory(ctx, session, queryText, deadline.signal, limits)
      historyMode = workspace.mode
      workspaceHistory = workspace.sessions
      workspaceCandidates = workspace.candidates
    }
    assertNotAborted(deadline.signal)

    const imageCapable = Array.isArray(prepared.inputModalities) && prepared.inputModalities.includes('image')
    const imageBlocks = await attachImages(ctx, normalized.attachments, imageCapable, deadline.signal)
    assertNotAborted(deadline.signal)
    const imagePixelsAvailable = imageBlocks.length > 0
    const extractedTextCount = normalized.attachments.filter((attachment) => (
      attachment.kind === 'file' && typeof attachment.textExcerpt === 'string' && attachment.textExcerpt.trim() !== ''
    )).length
    const metadataOnlyCount = normalized.attachments.filter((attachment) => (
      attachment.kind === 'file'
        ? !(typeof attachment.textExcerpt === 'string' && attachment.textExcerpt.trim() !== '')
        : !attachment.includePixels
    )).length

    const history = historyMode === 'current_session' ? currentHistory.entries
      : currentHistory.entries.length > 0 ? currentHistory.entries : []
    const dataText = buildModelMessages({
      snapshot: normalized.snapshot,
      tokenInfo,
      history,
      historyMode,
      workspaceHistory,
      attachments: normalized.attachments,
      imagePixelsAvailable,
      clarification: normalized.clarification,
    })
    const initialMessages = [{
      role: 'user',
      content: [{ type: 'text', text: dataText }, ...imageBlocks],
    }]

    let rawOutput = await performModelCall(ctx, prepared, route, config, initialMessages, deadline.signal, normalized.sessionId)
    let result
    let repaired = false
    try {
      result = validateModelResult(rawOutput, normalized.snapshot, tokenInfo)
    } catch (error) {
      if (!(error instanceof EnhancerError) || error.code !== 'invalid_model_output') throw error
      repaired = true
      const retryPrepared = await prepareModel(ctx, route, config, deadline.signal)
      const repairMessages = [...initialMessages, {
        role: 'user',
        content: [{ type: 'text', text: createRepairMessage(error, rawOutput) }],
      }]
      rawOutput = await performModelCall(ctx, retryPrepared, route, config, repairMessages, deadline.signal, normalized.sessionId)
      try {
        result = validateModelResult(rawOutput, normalized.snapshot, tokenInfo)
      } catch (secondError) {
        if (secondError instanceof EnhancerError) throw secondError
        throw new EnhancerError('invalid_model_output', secondError instanceof Error ? secondError.message : 'Model returned an invalid result')
      }
    }

    return {
      ...result,
      meta: {
        model: {
          provider: route.provider,
          model: route.model,
          ...(prepared.config?.reasoningEffort === undefined ? {} : { reasoningEffort: prepared.config.reasoningEffort }),
        },
        contextMode: historyMode,
        historyMessages: history.length,
        workspaceSessions: workspaceHistory.length,
        workspaceCandidates,
        attachmentCount: normalized.attachments.length,
        extractedTextCount,
        imagesIncluded: imageBlocks.length,
        metadataOnlyCount,
        structured: tokenInfo.tokens.length > 0,
        repaired,
        elapsedMs: Math.max(0, now() - startedAt),
      },
    }
  } catch (error) {
    if (deadline.timedOut()) {
      throw new EnhancerError('llm_timeout', 'The enhancement request timed out', { status: 504, cause: error })
    }
    if (signal?.aborted || error?.code === 'cancelled') {
      throw new EnhancerError('cancelled', 'Request cancelled', { status: 499, cause: error })
    }
    if (error instanceof EnhancerError) throw error
    throw new EnhancerError('internal_error', 'Prompt enhancement failed', { status: 500, cause: error })
  } finally {
    deadline.dispose()
  }
}

export { draftKey }
