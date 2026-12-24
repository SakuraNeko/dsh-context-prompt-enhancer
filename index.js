/** Host half: authenticated same-origin bridge between the Client UI and DSH's LLM/session services. */
import { DEFAULT_LIMITS, EnhancerError, isPlainObject } from './lib/core.js'
import { runEnhancement } from './lib/engine.js'

export const inject = ['webServer', 'llm']

const ROUTE_ENHANCE = '/api/prompt-enhancer/enhance'
const ROUTE_OPTIONS = '/api/prompt-enhancer/options'
const MAX_BODY_BYTES = 20 * 1024 * 1024

function clampInteger(value, fallback, min, max) {
  return Number.isSafeInteger(value) ? Math.min(max, Math.max(min, value)) : fallback
}

export function normalizeConfig(raw) {
  const source = isPlainObject(raw) ? raw : {}
  let modelOverride = null
  if (isPlainObject(source.modelOverride)) {
    const provider = typeof source.modelOverride.provider === 'string' ? source.modelOverride.provider.trim() : ''
    const model = typeof source.modelOverride.model === 'string' ? source.modelOverride.model.trim() : ''
    if (provider !== '' && model !== '') {
      const reasoningEffort = typeof source.modelOverride.reasoningEffort === 'string' && source.modelOverride.reasoningEffort.trim() !== ''
        ? source.modelOverride.reasoningEffort.trim()
        : undefined
      modelOverride = { provider, model, ...(reasoningEffort === undefined ? {} : { reasoningEffort }) }
    }
  }
  const followSessionModel = modelOverride === null
    ? true
    : source.followSessionModel === true
  return {
    applyMode: source.applyMode === 'direct' ? 'direct' : 'preview',
    followSessionModel,
    modelOverride: followSessionModel ? null : modelOverride,
    timeoutMs: clampInteger(source.timeoutMs, 120_000, 5_000, 300_000),
    maxOutputTokens: clampInteger(source.maxOutputTokens, 4096, 256, 32_768),
    limits: {
      ...DEFAULT_LIMITS,
      maxDraftChars: clampInteger(source.maxDraftChars, DEFAULT_LIMITS.maxDraftChars, 500, 100_000),
      maxContextChars: clampInteger(source.maxContextChars, DEFAULT_LIMITS.maxContextChars, 1000, 100_000),
      maxWorkspaceChars: clampInteger(source.maxWorkspaceChars, DEFAULT_LIMITS.maxWorkspaceChars, 0, 50_000),
      maxOutputChars: clampInteger(source.maxOutputChars, DEFAULT_LIMITS.maxOutputChars, 500, 50_000),
    },
  }
}

function sendJson(res, status, value) {
  if (res.destroyed || res.writableEnded) return
  const payload = JSON.stringify(value)
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Length', Buffer.byteLength(payload))
  res.end(payload)
}

async function readJsonBody(req) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > MAX_BODY_BYTES) {
      throw new EnhancerError('request_too_large', 'Request body is too large', { status: 413 })
    }
    chunks.push(buffer)
  }
  if (size === 0) throw new EnhancerError('invalid_request', 'Request body is empty', { status: 400 })
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new EnhancerError('invalid_request', 'Request body must be valid JSON', { status: 400 })
  }
}

async function listCatalog(ctx) {
  try {
    const controller = ctx.get('modelController')
    if (controller !== undefined && controller !== null && typeof controller.catalog === 'function') {
      const catalog = await controller.catalog()
      if (isPlainObject(catalog)) return catalog
    }
  } catch {
    // Fall through to a basic catalog assembled from the LLM registry.
  }
  const llm = ctx.get('llm')
  if (llm === undefined || llm === null || typeof llm.listProviders !== 'function') return null
  try {
    const providers = await llm.listProviders()
    const groups = []
    for (const provider of Array.isArray(providers) ? providers : []) {
      let models = []
      try {
        models = await llm.listModels(provider.id)
      } catch {
        models = []
      }
      groups.push({
        id: provider.id,
        name: provider.name ?? provider.id,
        models: models.map((model) => ({
          id: model.id,
          name: model.name ?? model.id,
          ...(model.description === undefined ? {} : { description: model.description }),
          ...(model.reasoning === undefined ? {} : { reasoning: model.reasoning }),
        })),
      })
    }
    return { default: null, routableProviders: groups.map((group) => group.id), groups, failures: [] }
  } catch {
    return null
  }
}

function publicFailure(error) {
  if (error instanceof EnhancerError) {
    return { status: error.status ?? 500, code: error.code, message: error.message }
  }
  return { status: 500, code: 'internal_error', message: 'Prompt enhancement failed' }
}

/** Register both same-origin routes; they remain authenticated by webServer's default required policy. */
export function apply(ctx, rawConfig = {}) {
  const config = normalizeConfig(rawConfig)
  ctx.effect(() => {
    const disposeEnhance = ctx.webServer.register({
      kind: 'exact',
      path: ROUTE_ENHANCE,
      auth: 'required',
      handler: async (req, res) => {
        if (req.method !== 'POST') {
          res.setHeader('Allow', 'POST')
          sendJson(res, 405, { ok: false, error: { code: 'method_not_allowed', message: 'Use POST' } })
          return
        }
        const controller = new AbortController()
        const onClose = () => {
          if (!res.writableEnded) controller.abort()
        }
        res.on('close', onClose)
        try {
          const payload = await readJsonBody(req)
          const result = await runEnhancement({
            ctx,
            request: payload,
            signal: controller.signal,
            config,
            limits: config.limits,
          })
          sendJson(res, 200, { ok: true, result })
        } catch (error) {
          const failure = publicFailure(error)
          if (failure.code !== 'cancelled' || !res.destroyed) {
            sendJson(res, failure.status, { ok: false, error: { code: failure.code, message: failure.message } })
          }
        } finally {
          res.off('close', onClose)
        }
      },
    })
    const disposeOptions = ctx.webServer.register({
      kind: 'exact',
      path: ROUTE_OPTIONS,
      auth: 'required',
      handler: async (req, res) => {
        if (req.method !== 'GET') {
          res.setHeader('Allow', 'GET')
          sendJson(res, 405, { ok: false, error: { code: 'method_not_allowed', message: 'Use GET' } })
          return
        }
        try {
          const catalog = await listCatalog(ctx)
          sendJson(res, 200, {
            ok: true,
            defaults: {
              applyMode: config.applyMode,
              followSessionModel: config.followSessionModel,
              modelOverride: config.modelOverride,
            },
            catalog,
          })
        } catch (error) {
          const failure = publicFailure(error)
          sendJson(res, failure.status, { ok: false, error: { code: failure.code, message: failure.message } })
        }
      },
    })
    return () => {
      disposeOptions?.()
      disposeEnhance?.()
    }
  }, 'prompt-enhancer: authenticated routes')
}
