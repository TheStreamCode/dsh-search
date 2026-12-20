/** Search runtime shared by the ctx.web provider and the optional tools. */

import { ENGINE_IDS, KEYED_ENGINES, runEngine } from './engines.js'
import { createKeyResolver } from './keys.js'
import { clampInt, normalizeRecency, shortError } from './text.js'

export const PROVIDER_ID = 'quick-search'
const CACHE_MAX_ENTRIES = 50

/**
 * Validate the configured engine order.
 * @param {unknown} value - Candidate ids.
 * @returns {string[]} Known engine ids in the configured order.
 */
function normalizeEngines(value) {
  if (!Array.isArray(value)) return [...ENGINE_IDS]
  const seen = new Set()
  const out = []
  for (const id of value) {
    if (typeof id !== 'string') continue
    const key = id.trim().toLowerCase()
    if (!ENGINE_IDS.includes(key) || seen.has(key)) continue
    seen.add(key)
    out.push(key)
  }
  return out.length > 0 ? out : [...ENGINE_IDS]
}

/**
 * Build the search runtime: one in-memory LRU cache, per-engine cooldown, and
 * fallback through the configured engines. Keyed engines are skipped when no
 * credential or environment key resolves.
 * @param {object} ctx - Plugin context used for credentials and logging.
 * @param {object} [config] - engines, cacheTtlSeconds.
 * @returns {{engines: string[], cacheTtlSeconds: number, search: Function, invalidate: () => void}} Search runtime.
 */
export function createSearchRuntime(ctx, config = {}) {
  const engines = normalizeEngines(config.engines)
  const cacheTtlSeconds = clampInt(config.cacheTtlSeconds, 300, 0, 86400)
  const cacheTtlMs = cacheTtlSeconds * 1000
  const cache = new Map()
  const cooldownUntil = new Map()
  const resolveKey = createKeyResolver(ctx)

  /** Forget cached answers and cooldowns after the credential set changes. */
  function invalidate() {
    cache.clear()
    cooldownUntil.clear()
  }

  async function search(rawQuery, options = {}, signal) {
    const query = typeof rawQuery === 'string' ? rawQuery.trim() : ''
    if (!query) throw new Error('query is required')
    const maxResults = clampInt(options.maxResults, 10, 1, 20)
    const recency = normalizeRecency(options.recency)
    if (signal?.aborted) throw signal.reason ?? new Error('aborted')

    const cacheKey = JSON.stringify([engines, query, maxResults, recency ?? null])
    if (cacheTtlMs > 0) {
      const hit = cache.get(cacheKey)
      if (hit !== undefined) {
        if (hit.expires > Date.now()) {
          cache.delete(cacheKey)
          cache.set(cacheKey, hit)
          return hit.value
        }
        cache.delete(cacheKey)
      }
    }

    const now = Date.now()
    const fresh = engines.filter((id) => (cooldownUntil.get(id) ?? 0) <= now)
    // While any engine is fresh, skip the cooling ones. If all are cooling, try the whole order again.
    const order = fresh.length > 0 ? fresh : engines
    const errors = []

    for (const engineId of order) {
      if (signal?.aborted) throw signal.reason ?? new Error('aborted')
      let key = ''
      const keyEnv = KEYED_ENGINES[engineId]
      if (keyEnv !== undefined) {
        key = await resolveKey(keyEnv)
        if (!key) {
          errors.push(`${engineId}: no API key`)
          continue
        }
      }
      try {
        const result = await runEngine(engineId, { query, maxResults, recency }, { key, signal })
        if (!result.sources || result.sources.length === 0) {
          errors.push(`${engineId}: no results`)
          cooldownUntil.set(engineId, Date.now() + 30_000)
          continue
        }
        if (cacheTtlMs > 0) {
          cache.set(cacheKey, { expires: Date.now() + cacheTtlMs, value: result })
          while (cache.size > CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value)
        }
        return result
      } catch (error) {
        if (signal?.aborted) throw signal.reason ?? error
        let message = shortError(error)
        if (key) message = message.split(key).join('[redacted]')
        errors.push(`${engineId}: ${message}`)
        const status = error?.status
        const pause = status === 401 || status === 402 || status === 429 ? 120_000 : 30_000
        cooldownUntil.set(engineId, Date.now() + pause)
      }
    }

    throw new Error(`search failed (${errors.join('; ')})`)
  }

  return { engines, cacheTtlSeconds, search, invalidate }
}

/**
 * The `ctx.web` search provider registration object.
 * @param {{engines: string[], search: Function}} runtime - Search runtime.
 * @returns {object} WebSearchProvider.
 */
export function createSearchProvider(runtime) {
  return {
    id: PROVIDER_ID,
    title: 'Quick Search',
    description: {
      en: 'Free-first web search: Exa, Tavily, Brave, or Baidu Qianfan when their API keys are configured, with keyless DuckDuckGo and Bing fallback. No account required.',
      it: 'Ricerca web gratuita: Exa, Tavily, Brave o Baidu Qianfan se le rispettive chiavi API sono configurate, con fallback gratuito su DuckDuckGo e Bing. Nessun account richiesto.',
    },
    available: () => runtime.engines.length > 0,
    search: (request, signal) => runtime.search(request?.query, { maxResults: request?.maxResults }, signal),
  }
}
