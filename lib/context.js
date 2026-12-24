/** Read visible conversation evidence without exposing system prompts or hidden reasoning. */
import { DEFAULT_LIMITS, clipText, extractTextBlocks, selectRecentHistory } from './core.js'

function textFromMessage(message) {
  if (message === null || typeof message !== 'object') return ''
  return extractTextBlocks(message.content).trim()
}

/** Convert one DSH LLM message to a safe context entry, dropping hidden or non-human noise. */
export function messageToEntry(message) {
  if (message === null || typeof message !== 'object') return null
  if (message.role === 'user') {
    if (message.source !== undefined && message.source?.kind !== 'user') return null
    const text = textFromMessage(message)
    return text === '' ? null : { role: 'user', text }
  }
  if (message.role === 'assistant') {
    const text = textFromMessage(message)
    return text === '' ? null : { role: 'assistant', text }
  }
  if (message.role === 'tool' && message.isError === true) {
    const text = textFromMessage(message)
    return text === '' ? null : { role: 'tool_error', text }
  }
  return null
}

function messageFromSurfaceEvent(event) {
  if (event.type === 'user/message') return event.data?.message ?? event.data
  if (event.type === 'assistant/message') return event.data?.message
  if (event.type === 'tool/result') return event.data?.message
  return null
}

/** Extract only visible human/assistant text from cold surface events. */
export function surfaceEventsToEntries(events) {
  const entries = []
  for (const event of Array.isArray(events) ? events : []) {
    const message = messageFromSurfaceEvent(event)
    const entry = messageToEntry(message)
    if (entry !== null && entry.role !== 'tool_error') entries.push(entry)
  }
  return entries
}

/**
 * Collect recent visible history for a live session. `humanUserCount` is read before clipping
 * so callers can distinguish a new session from one with prior user requests.
 */
export function collectCurrentHistory(session, limits = DEFAULT_LIMITS) {
  let messages = []
  try {
    if (typeof session?.deriveMessages === 'function') messages = session.deriveMessages()
  } catch {
    messages = []
  }
  const entries = []
  let humanUserCount = 0
  for (const message of Array.isArray(messages) ? messages : []) {
    const entry = messageToEntry(message)
    if (entry === null) continue
    if (entry.role === 'user') humanUserCount += 1
    entries.push(entry)
  }
  return {
    entries: selectRecentHistory(entries, { maxChars: limits.maxContextChars, maxEntries: limits.maxHistoryEntries }),
    humanUserCount,
  }
}

/**
 * For a new session only: find same-workspace prior sessions. Uses ranked cross-session search
 * when the query is meaningful, then supplements it with recent same-workspace sessions.
 * Reads only visible message text from each selected session's current surface.
 */
export async function collectWorkspaceHistory(ctx, session, queryText, signal, limits = DEFAULT_LIMITS) {
  const empty = { mode: 'none', sessions: [], candidates: 0 }
  if (typeof ctx?.get !== 'function') return empty
  const queryService = ctx.get('sessionQuery')
  if (queryService === undefined || queryService === null) return empty
  const cwd = typeof session?.header?.cwd === 'string' && session.header.cwd !== ''
    ? session.header.cwd
    : null
  if (cwd === null) return empty

  const query = queryText.replace(/\s+/gu, ' ').trim().slice(0, 300)
  const hits = []
  if (query.length >= 2 && typeof queryService.searchSessions === 'function') {
    try {
      const page = await queryService.searchSessions({
        query,
        sessionFilters: [{ kind: 'cwd', values: [cwd] }],
        limit: Math.max(1, limits.maxWorkspaceSessions) + 2,
      }, { signal })
      for (const item of page?.items ?? []) hits.push(item)
    } catch {
      // A deployment without a full-text backend still gets recency-based workspace context.
    }
  }

  let records = []
  try {
    if (typeof queryService.filterSessions === 'function') {
      records = await queryService.filterSessions([{ kind: 'cwd', values: [cwd] }], signal)
    }
  } catch {
    records = []
  }
  const eligible = (record) => record?.header?.id !== undefined
    && record.header.id !== session.id
    && record.header.origin !== 'subagent'
  const recent = [...records].filter(eligible).sort((left, right) => right.header.createdAt - left.header.createdAt)
  const ordered = []
  const seen = new Set()
  for (const item of [...hits.filter(eligible), ...recent]) {
    const id = item.header.id
    if (seen.has(id)) continue
    seen.add(id)
    ordered.push({ id, snippet: typeof item.bestMatch?.snippet === 'string' ? item.bestMatch.snippet : null, ranked: item.bestMatch !== undefined })
    if (ordered.length >= limits.maxWorkspaceSessions) break
  }
  if (ordered.length === 0) return empty

  const perSessionChars = Math.max(800, Math.floor(limits.maxWorkspaceChars / limits.maxWorkspaceSessions))
  const sessions = []
  for (const candidate of ordered) {
    let entries = []
    try {
      if (typeof queryService.readSurface === 'function') {
        const surface = await queryService.readSurface(candidate.id)
        entries = surfaceEventsToEntries(surface?.events ?? [])
      }
    } catch {
      entries = []
    }
    const messages = selectRecentHistory(entries, { maxChars: perSessionChars, maxEntries: 8 })
    const snippet = candidate.snippet === null ? null : clipText(candidate.snippet.replace(/\s+/gu, ' ').trim(), 800)
    if (messages.length === 0 && (snippet === null || snippet === '')) continue
    sessions.push({
      relation: candidate.ranked ? 'search_hit' : 'recent_same_workspace',
      match_snippet: snippet && snippet !== '' ? snippet : null,
      messages,
    })
  }
  return {
    mode: sessions.length > 0 ? 'workspace_search' : 'none',
    sessions,
    candidates: ordered.length,
  }
}
