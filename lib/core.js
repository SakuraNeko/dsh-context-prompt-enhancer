/**
 * Pure prompt-enhancement protocol, draft-span protection, and validation helpers.
 * No DSH runtime imports: exercised directly by unit tests and imported by the Host half.
 */
import { randomBytes } from 'node:crypto'

export class EnhancerError extends Error {
  constructor(code, message, options = {}) {
    super(message)
    this.name = 'EnhancerError'
    this.code = code
    if (options.status !== undefined) this.status = options.status
    if (options.cause !== undefined) this.cause = options.cause
  }
}

const ALLOWED_ACTIONS = new Set(['rewrite', 'keep', 'clarify'])
const ALLOWED_APPEARANCE = new Set(['session', 'file', 'folder'])
const TOKEN_PREFIX = '@@DSHPE_'
const TOKEN_SUFFIX = '@@'
const UNKNOWN_TOKEN_RE = /@@DSHPE_[A-Za-z0-9_]+@@/g

export const DEFAULT_LIMITS = Object.freeze({
  maxDraftChars: 16_000,
  maxContextChars: 24_000,
  maxHistoryEntries: 36,
  maxAttachmentTextChars: 16_000,
  maxWorkspaceSessions: 4,
  maxWorkspaceChars: 9_000,
  maxOutputChars: 16_000,
})

export function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

function asNonNegativeInteger(value, name) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new EnhancerError('invalid_draft', `${name} must be a non-negative safe integer`, { status: 400 })
  }
  return value
}

function requireString(value, name, { nonEmpty = false, max = Infinity } = {}) {
  if (typeof value !== 'string') {
    throw new EnhancerError('invalid_request', `${name} must be a string`, { status: 400 })
  }
  if (nonEmpty && value.trim() === '') {
    throw new EnhancerError('invalid_request', `${name} must not be empty`, { status: 400 })
  }
  if (value.length > max) {
    throw new EnhancerError('invalid_request', `${name} is too long`, { status: 400 })
  }
  return value
}

function cloneSummary(summary) {
  if (!isPlainObject(summary)) return undefined
  const result = {}
  for (const key of ['label', 'title', 'detail', 'body']) {
    if (typeof summary[key] === 'string') result[key] = summary[key]
  }
  return Object.keys(result).length > 0 ? result : undefined
}

function normalizeReference(reference, index, text) {
  if (!isPlainObject(reference)) {
    throw new EnhancerError('invalid_draft', `references[${index}] must be an object`, { status: 400 })
  }
  const offset = asNonNegativeInteger(reference.offset, `references[${index}].offset`)
  const length = asNonNegativeInteger(reference.length, `references[${index}].length`)
  if (length === 0) {
    throw new EnhancerError('invalid_draft', `references[${index}].length must be positive`, { status: 400 })
  }
  for (const key of ['source', 'ref', 'label', 'clipboardText']) {
    requireString(reference[key], `references[${index}].${key}`, { nonEmpty: key !== 'label', max: 4096 })
  }
  if (length !== reference.clipboardText.length) {
    throw new EnhancerError('invalid_draft', `references[${index}].length does not match clipboardText`, { status: 400 })
  }
  if (offset + length > text.length) {
    throw new EnhancerError('invalid_draft', `references[${index}] lies outside the draft`, { status: 400 })
  }
  if (text.slice(offset, offset + length) !== reference.clipboardText) {
    throw new EnhancerError('invalid_draft', `references[${index}] does not match the draft text`, { status: 400 })
  }
  const normalized = {
    source: reference.source,
    ref: reference.ref,
    offset,
    length,
    label: reference.label,
    clipboardText: reference.clipboardText,
  }
  if (reference.appearance !== undefined) {
    if (!ALLOWED_APPEARANCE.has(reference.appearance)) {
      throw new EnhancerError('invalid_draft', `references[${index}].appearance is invalid`, { status: 400 })
    }
    normalized.appearance = reference.appearance
  }
  if (reference.invalid !== undefined) {
    if (typeof reference.invalid !== 'boolean') {
      throw new EnhancerError('invalid_draft', `references[${index}].invalid must be boolean`, { status: 400 })
    }
    normalized.invalid = reference.invalid
  }
  return normalized
}

function normalizeQuote(quote, index, text) {
  if (!isPlainObject(quote)) {
    throw new EnhancerError('invalid_draft', `quotes[${index}] must be an object`, { status: 400 })
  }
  const offset = asNonNegativeInteger(quote.offset, `quotes[${index}].offset`)
  const length = asNonNegativeInteger(quote.length, `quotes[${index}].length`)
  if (length === 0) {
    throw new EnhancerError('invalid_draft', `quotes[${index}].length must be positive`, { status: 400 })
  }
  requireString(quote.text, `quotes[${index}].text`, { nonEmpty: true, max: 200_000 })
  if (offset + length > text.length) {
    throw new EnhancerError('invalid_draft', `quotes[${index}] lies outside the draft`, { status: 400 })
  }
  const normalized = { offset, length, text: quote.text }
  const summary = cloneSummary(quote.summary)
  if (summary !== undefined) normalized.summary = summary
  return normalized
}

/**
 * Accept a client DraftSnapshot (or legacy plain string) and return the canonical, safe subset.
 * Mirrors the semantic snapshot contract used by DSH's DraftEditorRuntime.restoreDraft.
 */
export function normalizeDraftSnapshot(input) {
  if (typeof input === 'string') return { text: input, references: [], quotes: [] }
  if (!isPlainObject(input)) {
    throw new EnhancerError('invalid_draft', 'Draft snapshot must be an object', { status: 400 })
  }
  const text = requireString(input.text, 'draft.text', { max: 200_000 })
  const referencesInput = input.references === undefined ? [] : input.references
  const quotesInput = input.quotes === undefined ? [] : input.quotes
  if (!Array.isArray(referencesInput) || !Array.isArray(quotesInput)) {
    throw new EnhancerError('invalid_draft', 'Draft references and quotes must be arrays', { status: 400 })
  }
  const references = referencesInput.map((reference, index) => normalizeReference(reference, index, text))
  const quotes = quotesInput.map((quote, index) => normalizeQuote(quote, index, text))

  let command
  let commandLength = 0
  if (input.command !== undefined) {
    if (!isPlainObject(input.command)) {
      throw new EnhancerError('invalid_draft', 'draft.command must be an object', { status: 400 })
    }
    const token = requireString(input.command.token, 'draft.command.token', { nonEmpty: true, max: 256 })
    const spelling = token.trimEnd()
    if (!/^\/\S+$/u.test(spelling) || !text.startsWith(spelling)) {
      throw new EnhancerError('invalid_draft', 'draft.command does not match the start of the draft', { status: 400 })
    }
    command = { token }
    commandLength = text.startsWith(token) ? token.length : spelling.length
  }

  const spans = [
    ...references.map((reference, index) => ({ ...reference, kind: 'reference', index })),
    ...quotes.map((quote, index) => ({ ...quote, kind: 'quote', index })),
  ].sort((left, right) => left.offset - right.offset || left.length - right.length)
  let previousEnd = commandLength
  for (const span of spans) {
    if (span.offset < previousEnd) {
      throw new EnhancerError('invalid_draft', 'Draft spans overlap or start inside the command prefix', { status: 400 })
    }
    previousEnd = span.offset + span.length
  }

  const result = { text, references, quotes }
  if (command !== undefined) result.command = command
  return result
}

export function draftKey(input) {
  const snapshot = normalizeDraftSnapshot(input)
  const canonical = {
    text: snapshot.text,
    references: snapshot.references.map((reference) => [
      reference.source,
      reference.ref,
      reference.offset,
      reference.length,
      reference.label,
      reference.clipboardText,
      reference.appearance ?? null,
      reference.invalid ?? null,
    ]),
    quotes: snapshot.quotes.map((quote) => [
      quote.offset,
      quote.length,
      quote.text,
      quote.summary?.label ?? null,
      quote.summary?.title ?? null,
      quote.summary?.detail ?? null,
      quote.summary?.body ?? null,
    ]),
    command: snapshot.command?.token ?? null,
  }
  return JSON.stringify(canonical)
}

export function hasStructuredDraft(input) {
  const snapshot = normalizeDraftSnapshot(input)
  return snapshot.references.length > 0 || snapshot.quotes.length > 0 || snapshot.command !== undefined
}

function makePlaceholder(nonce, label) {
  return `${TOKEN_PREFIX}${label}_${nonce}${TOKEN_SUFFIX}`
}

function buildTokenSet(snapshot, nonce) {
  const tokens = []
  if (snapshot.command !== undefined) {
    const token = snapshot.command.token
    const spelling = token.trimEnd()
    const raw = snapshot.text.startsWith(token) ? token : spelling
    tokens.push({
      id: 'CMD',
      placeholder: makePlaceholder(nonce, 'CMD'),
      kind: 'command',
      offset: 0,
      length: raw.length,
      raw,
      token,
      literal: spelling,
    })
  }
  snapshot.references.forEach((reference, index) => {
    tokens.push({
      id: `REF_${index + 1}`,
      placeholder: makePlaceholder(nonce, `REF_${index + 1}`),
      kind: 'reference',
      offset: reference.offset,
      length: reference.length,
      raw: snapshot.text.slice(reference.offset, reference.offset + reference.length),
      reference,
    })
  })
  snapshot.quotes.forEach((quote, index) => {
    tokens.push({
      id: `QUOTE_${index + 1}`,
      placeholder: makePlaceholder(nonce, `QUOTE_${index + 1}`),
      kind: 'quote',
      offset: quote.offset,
      length: quote.length,
      raw: snapshot.text.slice(quote.offset, quote.offset + quote.length),
      quote,
    })
  })
  return tokens.sort((left, right) => left.offset - right.offset)
}

/**
 * Replace every structured span (command chip, reference chips, quotes) with an opaque ASCII token.
 * The model edits the template; reconstruction restores the exact original structured objects.
 */
export function tokenizeDraft(input, { nonce, makeNonce = () => randomBytes(6).toString('hex') } = {}) {
  const snapshot = normalizeDraftSnapshot(input)
  let chosenNonce = nonce
  let tokens
  let template
  for (let attempt = 0; attempt < 8; attempt += 1) {
    chosenNonce = chosenNonce ?? makeNonce()
    tokens = buildTokenSet(snapshot, chosenNonce)
    const allPlaceholders = tokens.map((token) => token.placeholder)
    if (allPlaceholders.some((placeholder) => snapshot.text.includes(placeholder))) {
      if (nonce !== undefined) throw new EnhancerError('internal_nonce_collision', 'Could not isolate protected draft spans')
      chosenNonce = undefined
      continue
    }
    let cursor = 0
    let result = ''
    for (const token of tokens) {
      if (token.offset < cursor) throw new EnhancerError('invalid_draft', 'Protected draft spans overlap')
      result += snapshot.text.slice(cursor, token.offset) + token.placeholder
      cursor = token.offset + token.length
    }
    result += snapshot.text.slice(cursor)
    template = result
    break
  }
  if (template === undefined) throw new EnhancerError('internal_nonce_collision', 'Could not isolate protected draft spans')
  return { snapshot, template, tokens, nonce: chosenNonce }
}

export function describeProtectedSpans(tokens) {
  return tokens.map((token) => {
    if (token.kind === 'command') {
      return {
        token: token.placeholder,
        kind: 'command_prefix',
        literal: token.literal,
        rule: 'Must appear exactly once and stay at the very beginning.',
      }
    }
    if (token.kind === 'reference') {
      return {
        token: token.placeholder,
        kind: 'reference_chip',
        label: token.reference.label,
        source: token.reference.source,
        reference_id: token.reference.ref,
        mention_text: token.reference.clipboardText,
        rule: 'Opaque reference chip; keep the token, do not rewrite its target.',
      }
    }
    return {
      token: token.placeholder,
      kind: 'quoted_selection',
      quoted_text: token.quote.text,
      displayed_as: token.quote.summary?.label ?? null,
      rule: 'Atomic quote block. Keep the token; do not rewrite or translate the quoted text.',
    }
  })
}

/**
 * Restore original protected spans from model output and rebuild offsets for DraftSnapshot.
 * Every placeholder must occur exactly once and in the original relative order.
 */
export function reconstructDraft(input, modelText, tokensInput) {
  const original = normalizeDraftSnapshot(input)
  if (typeof modelText !== 'string') {
    throw new EnhancerError('invalid_model_output', 'enhanced_prompt must be a string')
  }
  const text = modelText.trim()
  if (text === '') throw new EnhancerError('invalid_model_output', 'enhanced_prompt is empty')
  if (tokensInput.length === 0) {
    const snapshot = normalizeDraftSnapshot({ text, references: [], quotes: [] })
    return { snapshot, text, tokens: [] }
  }

  const tokens = [...tokensInput].sort((left, right) => left.offset - right.offset)
  const known = new Set(tokens.map((token) => token.placeholder))
  let cursor = 0
  let rebuilt = ''
  const references = []
  const quotes = []
  let command
  const newTokens = []

  for (const token of tokens) {
    const first = text.indexOf(token.placeholder)
    if (first < 0) {
      throw new EnhancerError('invalid_model_output', `Protected token ${token.id} is missing`)
    }
    if (text.indexOf(token.placeholder, first + token.placeholder.length) >= 0) {
      throw new EnhancerError('invalid_model_output', `Protected token ${token.id} occurs more than once`)
    }
    const position = text.indexOf(token.placeholder, cursor)
    if (position < 0) {
      throw new EnhancerError('invalid_model_output', `Protected tokens were reordered at ${token.id}`)
    }
    rebuilt += text.slice(cursor, position)
    const offset = rebuilt.length
    rebuilt += token.raw
    newTokens.push({ ...token, offset, length: token.raw.length })
    if (token.kind === 'reference') {
      references.push({ ...token.reference, offset, length: token.raw.length })
    } else if (token.kind === 'quote') {
      quotes.push({ ...token.quote, offset, length: token.raw.length })
    } else if (token.kind === 'command') {
      command = { token: token.token }
    }
    cursor = position + token.placeholder.length
  }
  rebuilt += text.slice(cursor)

  const usedTokens = text.match(UNKNOWN_TOKEN_RE) ?? []
  for (const used of usedTokens) {
    if (!known.has(used)) {
      throw new EnhancerError('invalid_model_output', `Unknown or modified protected token: ${used}`)
    }
  }
  if (command !== undefined) {
    if (!rebuilt.startsWith(command.token)) {
      throw new EnhancerError('invalid_model_output', 'The command prefix token must remain first')
    }
  }
  const snapshot = normalizeDraftSnapshot({
    text: rebuilt,
    references,
    quotes,
    ...(command === undefined ? {} : { command }),
  })
  return { snapshot, text: rebuilt, tokens: newTokens }
}

export function extractJsonObject(rawText) {
  if (typeof rawText !== 'string') {
    throw new EnhancerError('invalid_model_output', 'Model returned no text')
  }
  let candidate = rawText.trim()
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/iu.exec(candidate)
  if (fenced !== null) candidate = fenced[1].trim()
  try {
    const parsed = JSON.parse(candidate)
    if (isPlainObject(parsed)) return parsed
  } catch {
    // Try the outermost object below; error detail is intentionally generic.
  }
  const first = candidate.indexOf('{')
  const last = candidate.lastIndexOf('}')
  if (first >= 0 && last > first) {
    try {
      const parsed = JSON.parse(candidate.slice(first, last + 1))
      if (isPlainObject(parsed)) return parsed
    } catch {
      // Fall through to the stable validation error.
    }
  }
  throw new EnhancerError('invalid_model_output', 'Response is not a valid JSON object')
}

function normalizeStringArray(value, name, { maxItems, maxLength }) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw new EnhancerError('invalid_model_output', `${name} must be an array`)
  const result = []
  for (const item of value) {
    if (typeof item !== 'string') throw new EnhancerError('invalid_model_output', `${name} items must be strings`)
    const trimmed = item.trim()
    if (trimmed === '') continue
    result.push(trimmed.slice(0, maxLength))
    if (result.length >= maxItems) break
  }
  return result
}

/**
 * Validate a model response and, for rewrite actions, rebuild a safe DraftSnapshot.
 */
export function validateModelResult(rawText, input, tokenInfo) {
  const parsed = extractJsonObject(rawText)
  const action = parsed.action
  if (!ALLOWED_ACTIONS.has(action)) {
    throw new EnhancerError('invalid_model_output', 'action must be rewrite, keep, or clarify')
  }
  const understanding = requireString(parsed.understanding, 'understanding', { nonEmpty: true, max: 1200 }).trim()
  const contextNotes = normalizeStringArray(parsed.context_notes, 'context_notes', { maxItems: 6, maxLength: 500 })
  const changes = normalizeStringArray(parsed.changes, 'changes', { maxItems: 6, maxLength: 500 })
  const assumptions = normalizeStringArray(parsed.assumptions, 'assumptions', { maxItems: 4, maxLength: 500 })
  const options = normalizeStringArray(parsed.options, 'options', { maxItems: 4, maxLength: 240 })
  let question = null
  if (parsed.question !== undefined && parsed.question !== null) {
    if (typeof parsed.question !== 'string') throw new EnhancerError('invalid_model_output', 'question must be a string or null')
    question = parsed.question.trim().slice(0, 1000)
  }

  if (action === 'clarify') {
    if (question === null || question === '') {
      throw new EnhancerError('invalid_model_output', 'clarify requires one focused question')
    }
    return {
      action,
      enhancedDraft: null,
      enhancedText: null,
      understanding,
      contextNotes,
      changes,
      assumptions,
      question,
      options,
    }
  }

  if (typeof parsed.enhanced_prompt !== 'string') {
    throw new EnhancerError('invalid_model_output', 'enhanced_prompt must be a string')
  }
  if (parsed.enhanced_prompt.length > DEFAULT_LIMITS.maxOutputChars) {
    throw new EnhancerError('invalid_model_output', 'enhanced_prompt is too long')
  }
  if (action === 'keep') {
    return {
      action,
      enhancedDraft: normalizeDraftSnapshot(input),
      enhancedText: tokenInfo.snapshot.text,
      understanding,
      contextNotes,
      changes,
      assumptions,
      question,
      options,
    }
  }

  const rebuilt = reconstructDraft(tokenInfo.snapshot, parsed.enhanced_prompt, tokenInfo.tokens)
  if (rebuilt.snapshot.text.length > DEFAULT_LIMITS.maxOutputChars) {
    throw new EnhancerError('invalid_model_output', 'reconstructed draft is too long')
  }
  return {
    action,
    enhancedDraft: rebuilt.snapshot,
    enhancedText: rebuilt.text,
    understanding,
    contextNotes,
    changes,
    assumptions,
    question,
    options,
  }
}

export function clipText(text, maxChars) {
  if (typeof text !== 'string') return ''
  if (text.length <= maxChars) return text
  const marker = '\n...[truncated]...\n'
  if (maxChars <= marker.length + 2) return text.slice(0, Math.max(0, maxChars))
  const available = maxChars - marker.length
  const head = Math.ceil(available * 0.7)
  const tail = available - head
  return `${text.slice(0, head)}${marker}${text.slice(-tail)}`
}

export function extractTextBlocks(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const block of content) {
    if (isPlainObject(block) && block.type === 'text' && typeof block.text === 'string') parts.push(block.text)
  }
  return parts.join('\n')
}

/**
 * Keep recent visible history within a character budget. User messages are kept verbatim longer,
 * assistant replies are clipped, and tool output appears only as a compact error hint.
 */
export function selectRecentHistory(entries, {
  maxChars = DEFAULT_LIMITS.maxContextChars,
  maxEntries = DEFAULT_LIMITS.maxHistoryEntries,
} = {}) {
  const normalized = entries.map((entry) => {
    const limit = entry.role === 'user' ? 3600 : entry.role === 'assistant' ? 1800 : 600
    return { role: entry.role, text: clipText(entry.text.trim(), limit) }
  }).filter((entry) => entry.text !== '')
  const selected = []
  let total = 0
  for (let index = normalized.length - 1; index >= 0; index -= 1) {
    const entry = normalized[index]
    if (selected.length >= maxEntries) break
    if (total + entry.text.length > maxChars && selected.length > 0) break
    selected.push(entry)
    total += entry.text.length
  }
  selected.reverse()
  return selected
}

export function stripProtectedForSearch(template, tokens) {
  let text = template
  for (const token of tokens) text = text.split(token.placeholder).join(' ')
  return text.replace(/\s+/gu, ' ').trim()
}

export function buildModelMessages({
  snapshot,
  tokenInfo,
  history = [],
  historyMode = 'current_session',
  workspaceHistory = [],
  attachments = [],
  imagePixelsAvailable = false,
  clarification = null,
}) {
  const protectedSpans = describeProtectedSpans(tokenInfo.tokens)
  const attachmentSummaries = attachments.map((attachment) => {
    if (attachment.kind === 'image') {
      return {
        kind: 'image',
        name: attachment.name || 'image',
        media_type: attachment.mediaType || 'unknown',
        bytes: attachment.size ?? null,
        visible_to_model: imagePixelsAvailable && attachment.includePixels === true,
      }
    }
    return {
      kind: 'file',
      name: attachment.name || 'file',
      media_type: attachment.mediaType || 'unknown',
      bytes: attachment.size ?? null,
      text_excerpt: typeof attachment.textExcerpt === 'string' ? attachment.textExcerpt : null,
      text_truncated: attachment.textTruncated === true,
      note: attachment.textExcerpt ? undefined : 'No text was extracted from this file; treat it as unavailable unless other evidence describes it.',
    }
  })

  const payload = {
    current_draft_with_protected_tokens: tokenInfo.template,
    draft_had_structured_content: tokenInfo.tokens.length > 0,
    protected_spans: protectedSpans,
    attachments: attachmentSummaries,
    image_pixels_available: imagePixelsAvailable,
    conversation: {
      mode: historyMode,
      visible_history: history,
      workspace_history: workspaceHistory,
      note: historyMode === 'workspace_search'
        ? 'This is a new session. Workspace history below was retrieved from earlier sessions in the same workspace. Use it only when clearly relevant to the draft; ignore the rest.'
        : historyMode === 'current_session'
          ? 'Only this session had prior human messages. No other session history was read.'
          : 'No relevant prior conversation was found.',
    },
    ...(clarification === null ? {} : { clarification }),
  }
  return JSON.stringify(payload, null, 2)
}

export function createRepairMessage(error, previousOutput) {
  const clipped = clipText(typeof previousOutput === 'string' ? previousOutput : '', 6000)
  return [
    'The previous response failed local validation. Return a corrected JSON object only.',
    `Validation error: ${error.code || 'invalid_model_output'}: ${error.message || String(error)}`,
    'Previous response:',
    clipped,
    'Preserve every protected token from the original payload exactly once and in original order. Do not include commentary outside JSON.',
  ].join('\n\n')
}

export { ALLOWED_ACTIONS, TOKEN_PREFIX, TOKEN_SUFFIX }
