/** Search engine adapters: keyed Exa/Tavily/Brave/Baidu and keyless DuckDuckGo Lite/Bing. */

import { httpError, parseJson, request } from './http.js'
import { cleanWhitespace, decodeEntities, stripHtml, truncate } from './text.js'

const API_USER_AGENT = 'dsh-quick-search/1.0'
const BROWSER_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const RECENCY_DAYS = { day: 1, week: 7, month: 31, year: 365 }
const BAIDU_RECENCY_DAYS = { day: 1, week: 6, month: 30, year: 364 }
// Tavily's strict publication-date filter drops undated results entirely. Keep it
// for the very recent windows, where undated pages are weak hits, and let undated
// pages through for month/year so the filter alone cannot empty the result set.
const TAVILY_STRICT_RECENCY = new Set(['day', 'week'])
// Each HTTP attempt gets this long. A full fallback chain can still reach DSH's 30 s web_search deadline.
const SEARCH_TIMEOUT_MS = 8000

/** Engine ids in default preference order. */
export const ENGINE_IDS = Object.freeze(['exa', 'tavily', 'brave', 'baidu', 'ddg', 'bing'])

/** Engines that require an API key. */
export const KEYED_ENGINES = Object.freeze({ exa: 'EXA_API_KEY', tavily: 'TAVILY_API_KEY', brave: 'BRAVE_API_KEY', baidu: 'BAIDU_API_KEY' })

const DAY_MS = 86_400_000

/** Keep only non-array object entries from an upstream list; malformed entries are ignored. */
function records(value) {
  return Array.isArray(value)
    ? value.filter((item) => item !== null && typeof item === 'object' && !Array.isArray(item))
    : []
}

/**
 * Validate a candidate URL and normalize it for deduplication.
 * @param {unknown} raw - Candidate URL.
 * @returns {string} Normalized http(s) URL or an empty string.
 */
function normalizeUrl(raw) {
  try {
    const url = new URL(decodeEntities(String(raw ?? '').trim()))
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return ''
    url.hash = ''
    return url.toString()
  } catch {
    return ''
  }
}

/**
 * Clean, bound, and deduplicate normalized sources.
 * @param {Array<object>} sources - Candidate sources with url plus optional title/snippet/publishedAt.
 * @param {number|undefined} maxResults - Requested cap, default 10.
 * @returns {{sources: Array<object>, truncated: boolean}} Normalized provider result.
 */
export function finalizeSources(sources, maxResults) {
  const limit = Number.isFinite(maxResults) && maxResults > 0 ? Math.floor(maxResults) : 10
  const seen = new Set()
  const out = []
  for (const source of sources) {
    if (!source || typeof source.url !== 'string') continue
    const url = normalizeUrl(source.url)
    if (!url || seen.has(url)) continue
    seen.add(url)
    const item = { url }
    if (typeof source.title === 'string' && source.title.trim()) item.title = truncate(cleanWhitespace(source.title), 240)
    if (typeof source.snippet === 'string' && source.snippet.trim()) item.snippet = truncate(cleanWhitespace(source.snippet), 600)
    if (typeof source.publishedAt === 'string' && source.publishedAt.trim()) item.publishedAt = source.publishedAt.trim().slice(0, 40)
    out.push(item)
    if (out.length >= limit) break
  }
  return { sources: out, truncated: false }
}

/** Request headers for HTML search endpoints that expect a browser-like client. */
function browserHeaders() {
  return {
    'user-agent': BROWSER_USER_AGENT,
    accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'accept-language': 'en-US,en;q=0.9',
  }
}

// ---------------------------------------------------------------------------
// Keyed engines
// ---------------------------------------------------------------------------

/** Exa REST search with optional publication-date floor. */
async function searchExa(query, maxResults, recency, key, signal) {
  const body = {
    query,
    type: 'auto',
    numResults: Math.min(maxResults ?? 10, 20),
    contents: { highlights: true },
  }
  if (recency) body.startPublishedDate = new Date(Date.now() - RECENCY_DAYS[recency] * DAY_MS).toISOString()
  const response = await request('https://api.exa.ai/search', {
    method: 'POST',
    redirect: 'error',
    timeoutMs: SEARCH_TIMEOUT_MS,
    headers: {
      authorization: `Bearer ${key}`,
      'content-type': 'application/json',
      accept: 'application/json',
      'user-agent': API_USER_AGENT,
    },
    body: JSON.stringify(body),
    signal,
  })
  if (!response.ok) throw httpError('Exa', response.status)
  const data = parseJson(response, 'Exa')
  const sources = records(data?.results).map((result) => ({
    url: result.url,
    title: result.title,
    snippet: Array.isArray(result.highlights)
      ? result.highlights.find((highlight) => typeof highlight === 'string' && highlight.trim())
      : typeof result.text === 'string' ? result.text.slice(0, 400) : undefined,
    publishedAt: result.publishedDate,
  }))
  return finalizeSources(sources, maxResults)
}

/** Tavily search with native fixed-window recency support. */
async function searchTavily(query, maxResults, recency, key, signal) {
  const body = {
    query,
    max_results: Math.min(maxResults ?? 10, 20),
    search_depth: 'basic',
    include_published_date: true,
  }
  if (recency) {
    body.time_range = recency
    if (TAVILY_STRICT_RECENCY.has(recency)) body.filter_by_published_date = true
  }
  const response = await request('https://api.tavily.com/search', {
    method: 'POST',
    redirect: 'error',
    timeoutMs: SEARCH_TIMEOUT_MS,
    headers: {
      authorization: `Bearer ${key}`,
      'content-type': 'application/json',
      accept: 'application/json',
      'user-agent': API_USER_AGENT,
    },
    body: JSON.stringify(body),
    signal,
  })
  if (!response.ok) throw httpError('Tavily', response.status)
  const data = parseJson(response, 'Tavily')
  const sources = records(data?.results).map((result) => ({
    url: result.url,
    title: result.title,
    snippet: typeof result.content === 'string' ? result.content.slice(0, 500) : undefined,
    publishedAt: typeof result.published_date === 'string' ? result.published_date : undefined,
  }))
  return finalizeSources(sources, maxResults)
}

/** Brave Web Search API with native freshness support. */
async function searchBrave(query, maxResults, recency, key, signal) {
  const params = new URLSearchParams({ q: query, count: String(Math.min(maxResults ?? 10, 20)) })
  params.set('text_decorations', 'false')
  if (recency) params.set('freshness', { day: 'pd', week: 'pw', month: 'pm', year: 'py' }[recency])
  const response = await request(`https://api.search.brave.com/res/v1/web/search?${params}`, {
    redirect: 'error',
    timeoutMs: SEARCH_TIMEOUT_MS,
    headers: {
      accept: 'application/json',
      'x-subscription-token': key,
      'user-agent': API_USER_AGENT,
    },
    signal,
  })
  if (!response.ok) throw httpError('Brave', response.status)
  const data = parseJson(response, 'Brave')
  const sources = records(data?.web?.results).map((result) => ({
    url: result.url,
    title: typeof result.title === 'string' ? stripHtml(result.title) : result.title,
    snippet: typeof result.description === 'string' ? stripHtml(result.description) : result.description,
    publishedAt: typeof result.page_age === 'string' ? result.page_age : undefined,
  }))
  return finalizeSources(sources, maxResults)
}

/** Baidu Qianfan Web Search (baidu_search_v2), with recency as a publication-date range. */
async function searchBaidu(query, maxResults, recency, key, signal) {
  const body = {
    messages: [{ role: 'user', content: query }],
    search_source: 'baidu_search_v2',
    resource_type_filter: [{ type: 'web', top_k: Math.min(maxResults ?? 10, 50) }],
  }
  if (recency) {
    const days = BAIDU_RECENCY_DAYS[recency]
    const start = new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10)
    const end = new Date(Date.now() + DAY_MS).toISOString().slice(0, 10)
    body.search_filter = { range: { page_time: { gte: start, lt: end } } }
  }
  const response = await request('https://qianfan.baidubce.com/v2/ai_search/web_search', {
    method: 'POST',
    redirect: 'error',
    timeoutMs: SEARCH_TIMEOUT_MS,
    headers: {
      authorization: `Bearer ${key}`,
      'content-type': 'application/json',
      accept: 'application/json',
      'user-agent': API_USER_AGENT,
    },
    body: JSON.stringify(body),
    signal,
  })
  if (!response.ok) throw httpError('Baidu', response.status)
  const data = parseJson(response, 'Baidu')
  if (data?.code !== undefined && data.code !== null && String(data.code) !== '0') {
    const message = typeof data.message === 'string' && data.message.trim()
      ? data.message.trim().slice(0, 240)
      : 'request failed'
    throw new Error(`Baidu API error: ${message}`)
  }
  const sources = records(data?.references)
    .filter((result) => result && (result.type === undefined || result.type === 'web'))
    .map((result) => ({
      url: result.url,
      title: result.title,
      snippet: typeof result.snippet === 'string' && result.snippet.trim()
        ? result.snippet
        : typeof result.content === 'string' ? result.content : undefined,
      publishedAt: typeof result.date === 'string' ? result.date : undefined,
    }))
  return finalizeSources(sources, maxResults)
}

// ---------------------------------------------------------------------------
// Keyless engines
// ---------------------------------------------------------------------------

/** Resolve DuckDuckGo redirect links (//duckduckgo.com/l/?uddg=...) to the target URL. */
function extractDdgUrl(raw) {
  let href = decodeEntities(raw ?? '').trim()
  if (!href) return ''
  if (href.startsWith('//')) href = `https:${href}`
  if (href.startsWith('/l/?')) href = `https://lite.duckduckgo.com${href}`
  try {
    const url = new URL(href)
    if (/(^|\.)duckduckgo\.com$/i.test(url.hostname)) {
      if (!url.pathname.startsWith('/l/')) return ''
      const target = url.searchParams.get('uddg')
      if (!target) return ''
      return target
    }
    return url.toString()
  } catch {
    return ''
  }
}

/**
 * Parse DuckDuckGo Lite result rows.
 * @param {string} html - Result page.
 * @returns {Array<{url: string, title: string, snippet?: string}>} Parsed sources.
 */
export function parseDdgLite(html) {
  const links = [...String(html ?? '').matchAll(/<a[^>]*class=['"][^'"]*result-link[^'"]*['"][^>]*>[\s\S]*?<\/a>/gi)].map((match) => match[0])
  const snippets = [...String(html ?? '').matchAll(/class=['"][^'"]*result-snippet[^'"]*['"][^>]*>([\s\S]*?)<\/td>/gi)].map((match) => match[1])
  return links.map((tag, index) => {
    const href = tag.match(/href=["']([^"']+)["']/i)?.[1]
    const titleHtml = tag.replace(/^<a[^>]*>/i, '').replace(/<\/a>$/i, '')
    const item = { url: extractDdgUrl(href), title: stripHtml(titleHtml) }
    const snippet = snippets[index]
    if (snippet) item.snippet = stripHtml(snippet)
    return item
  }).filter((source) => source.url)
}

/** DuckDuckGo Lite keyword search (no API key; supports df recency filter). */
async function searchDdg(query, maxResults, recency, _key, signal) {
  const params = new URLSearchParams({ q: query, adlt: 'off' })
  if (recency) params.set('df', { day: 'd', week: 'w', month: 'm', year: 'y' }[recency])
  // DuckDuckGo intermittently serves an empty results page on a first hit; one retry recovers it.
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await request(`https://lite.duckduckgo.com/lite/?${params}`, {
      timeoutMs: SEARCH_TIMEOUT_MS,
      headers: browserHeaders(),
      signal,
    })
    if (!response.ok) {
      if (attempt === 0 && (response.status === 429 || response.status >= 500)) continue
      throw httpError('DuckDuckGo', response.status)
    }
    const parsed = parseDdgLite(response.text)
    const result = finalizeSources(parsed, maxResults)
    if (result.sources.length > 0) return result
    if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error('DuckDuckGo returned no usable results')
}

/** Resolve Bing click-tracking redirect links to their target URL. */
function extractBingUrl(raw) {
  let href = decodeEntities(raw ?? '').trim()
  if (!href) return ''
  if (href.startsWith('//')) href = `https:${href}`
  else if (href.startsWith('/')) href = `https://www.bing.com${href}`
  try {
    const url = new URL(href)
    if (/(^|\.)bing\.com$/i.test(url.hostname)) {
      if (!/\/ck\/a/i.test(url.pathname)) return ''
      const encoded = url.searchParams.get('u')
      if (!encoded) return ''
      const base64 = encoded.startsWith('a1') ? encoded.slice(2) : encoded
      try {
        const decoded = Buffer.from(base64.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
        return /^https?:\/\//i.test(decoded) ? decoded : ''
      } catch {
        return ''
      }
    }
    return url.toString()
  } catch {
    return ''
  }
}

/**
 * Parse Bing organic result blocks.
 * @param {string} html - Result page.
 * @returns {Array<{url: string, title?: string, snippet?: string}>} Parsed sources.
 */
export function parseBing(html) {
  const blocks = String(html ?? '').match(/<li class="b_algo"[\s\S]*?<\/li>/g) ?? []
  const sources = []
  for (const block of blocks) {
    const href = block.match(/<h2[^>]*>[\s\S]*?<a[^>]*href=["']([^"']+)["']/i)?.[1]
      ?? block.match(/<a[^>]*href=["'](https?:\/\/[^"']+)["']/i)?.[1]
    const url = extractBingUrl(href)
    if (!url) continue
    const titleMatch = block.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i)
    const snippetMatch = block.match(/<p[^>]*>([\s\S]*?)<\/p>/i)
    sources.push({
      url,
      title: titleMatch ? stripHtml(titleMatch[1]) : undefined,
      snippet: snippetMatch ? stripHtml(snippetMatch[1]) : undefined,
    })
  }
  return sources
}

/**
 * Reject Bing pages that return a cached, unrelated SERP for an empty query.
 * @param {string} query - Original query.
 * @param {Array<object>} sources - Parsed sources.
 * @returns {boolean} Whether any source text overlaps the query.
 */
export function looksRelevant(query, sources) {
  const tokens = [...new Set(cleanWhitespace(decodeEntities(query).toLowerCase()).split(/[^a-z0-9\u00c0-\u024f]+/).filter((token) => token.length >= 2))]
  if (tokens.length === 0) return sources.length > 0
  return sources.some((source) => {
    const haystack = `${source.title ?? ''} ${source.snippet ?? ''} ${source.url ?? ''}`.toLowerCase()
    return tokens.some((token) => haystack.includes(token))
  })
}

/** Bing HTML search (no API key). */
async function searchBing(query, maxResults, _recency, _key, signal) {
  const params = new URLSearchParams({ q: query, adlt: 'off' })
  const response = await request(`https://www.bing.com/search?${params}`, {
    timeoutMs: SEARCH_TIMEOUT_MS,
    headers: browserHeaders(),
    signal,
  })
  if (!response.ok) throw httpError('Bing', response.status)
  const parsed = parseBing(response.text)
  if (parsed.length === 0 || !looksRelevant(query, parsed)) throw new Error('Bing returned no relevant results')
  const result = finalizeSources(parsed, maxResults)
  if (result.sources.length === 0) throw new Error('Bing returned no usable results')
  return result
}

/**
 * Run one engine.
 * @param {string} engineId - Engine id from ENGINE_IDS.
 * @param {{query: string, maxResults?: number, recency?: string}} input - Search controls.
 * @param {{key?: string, signal?: AbortSignal}} options - Resolved key and cancellation.
 * @returns {Promise<{sources: Array<object>, truncated: boolean}>} Normalized result.
 */
export async function runEngine(engineId, input, options = {}) {
  switch (engineId) {
    case 'exa': return searchExa(input.query, input.maxResults, input.recency, options.key, options.signal)
    case 'tavily': return searchTavily(input.query, input.maxResults, input.recency, options.key, options.signal)
    case 'brave': return searchBrave(input.query, input.maxResults, input.recency, options.key, options.signal)
    case 'baidu': return searchBaidu(input.query, input.maxResults, input.recency, options.key, options.signal)
    case 'ddg': return searchDdg(input.query, input.maxResults, input.recency, options.key, options.signal)
    case 'bing': return searchBing(input.query, input.maxResults, input.recency, options.key, options.signal)
    default: throw new Error(`unknown search engine "${engineId}"`)
  }
}
