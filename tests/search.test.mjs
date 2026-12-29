import assert from 'node:assert/strict'

const base = new URL('../', import.meta.url).href
const text = await import(base + 'lib/text.js')
const engines = await import(base + 'lib/engines.js')
const search = await import(base + 'lib/search.js')
const quickMod = await import(base + 'lib/tools/quick-search.js')
const weatherMod = await import(base + 'lib/tools/weather.js')
const scholarMod = await import(base + 'lib/tools/scholar.js')
const indexMod = await import(base + 'index.js')

const realFetch = globalThis.fetch
function mockFetch(handler) {
  globalThis.fetch = async (url, init = {}) => {
    const target = new URL(String(url))
    const result = await handler(target, init)
    if (result instanceof Response) return result
    return new Response(typeof result === 'string' ? result : JSON.stringify(result), { status: 200 })
  }
}
function json(body, status = 200) { return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }) }
function html(body, status = 200) { return new Response(body, { status, headers: { 'content-type': 'text/html' } }) }

// ---- text helpers ----
assert.equal(text.decodeEntities('A &amp; B &#x1F600; &#65; &quot;q&quot;'), 'A & B 😀 A "q"')
assert.equal(text.decodeEntities('&#xD800;'), '&#xD800;', 'surrogate numeric references are not decoded to invalid UTF-16')
assert.equal(text.stripHtml('<b>Hello</b> <i>world</i>'), 'Hello world')
assert.equal(text.htmlToText('<html><head><style>x</style></head><body><script>bad()</script><p>Nice &amp; clean</p></body></html>'), 'Nice & clean')
assert.equal(text.truncate('abcdefghij', 5), 'abcd…')
assert.equal(text.truncate('😀x', 2), '…', 'truncate must not leave a lone high surrogate')
assert.equal(text.truncate('a😀x', 3), 'a…')
assert.equal(text.truncate('abc', 0), '')
assert.equal(text.normalizeRecency('Week'), 'week')
assert.equal(text.normalizeRecency(' Week '), 'week')
assert.equal(text.normalizeRecency('   '), undefined)
assert.throws(() => text.normalizeRecency('hour'), /recency must be one of/)
assert.equal(text.clampInt('7', 3, 1, 5), 5)
assert.equal(text.clampInt(null, 10, 1, 20), 10, 'null is missing, not zero')
assert.equal(text.clampInt('', 300, 0, 86400), 300, 'an empty string is missing, not zero')
assert.equal(text.clampInt('  ', 300, 0, 86400), 300)
assert.equal(text.clampInt(true, 3, 1, 5), 3, 'booleans are not numbers')
assert.equal(text.clampInt([], 3, 1, 5), 3, 'arrays are not numbers')

// ---- DDG + Bing parsers ----
const ddgHtml = `<html><body><table>
<tr><td><a rel="nofollow" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2Fa&amp;rut=abc" class='result-link'>Example <b>Title</b></a></td></tr>
<tr><td class='result-snippet'>A short &amp; sweet snippet.</td></tr>
<tr><td><a rel="nofollow" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.org%2Fb" class='result-link'>Second</a></td></tr>
<tr><td class='result-snippet'>Second snippet</td></tr>
</table></body></html>`
const ddgParsed = engines.parseDdgLite(ddgHtml)
assert.equal(ddgParsed.length, 2)
assert.equal(ddgParsed[0].url, 'https://example.com/a')
assert.equal(ddgParsed[0].title, 'Example Title')
assert.equal(ddgParsed[0].snippet, 'A short & sweet snippet.')
assert.equal(ddgParsed[1].url, 'https://example.org/b')
const ddgResult = engines.finalizeSources(ddgParsed, 1)
assert.equal(ddgResult.sources.length, 1)
assert.equal(ddgResult.truncated, false)
// URLSearchParams already decodes uddg once; decoding twice corrupts escaped separators.
const ddgEncoded = engines.parseDdgLite(`<a class="result-link" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2F%3Fq%3Da%2526b">Encoded</a>`)
assert.equal(ddgEncoded[0].url, 'https://example.com/?q=a%26b')
const ddgEncodedPath = engines.parseDdgLite(`<a class="result-link" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.com%2F%2541">Path</a>`)
assert.equal(ddgEncodedPath[0].url, 'https://example.com/%41')

const bingTarget = 'https://docs.example.com/page?x=1'
const bingB64 = Buffer.from(bingTarget).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const bingHtml = `<ol id="b_results"><li class="b_algo"><h2><a href="https://www.bing.com/ck/a?!&&p=abc&u=a1${bingB64}&ntb=1">Bing <strong>Result</strong></a></h2><p>Snippet &amp; more</p></li></ol>`
const bingParsed = engines.parseBing(bingHtml)
assert.equal(bingParsed.length, 1)
assert.equal(bingParsed[0].url, bingTarget)
assert.equal(bingParsed[0].title, 'Bing Result')
assert.equal(bingParsed[0].snippet, 'Snippet & more')
assert.equal(engines.looksRelevant('docker network', [{ title: 'Docker networking guide', url: 'https://x.example', snippet: '' }]), true)
assert.equal(engines.looksRelevant('docker network', [{ title: 'Recipe', url: 'https://x.example', snippet: 'cooking' }]), false)
assert.equal(engines.parseBing(bingHtml.replace('https://www.bing.com/ck/a', '/ck/a'))[0].url, bingTarget)
assert.equal(engines.finalizeSources([{ url: 'https://example.com/a#part' }, { url: 'https://example.com/a' }], 5).sources.length, 1)
const invalidSources = engines.finalizeSources([
  { url: 'javascript:alert(1)', title: 'Script' },
  { url: 'ftp://example.com/a' },
  { url: 'not a url' },
  { url: 'https://Example.com:443/a#one', title: 'One' },
  { url: 'https://example.com/a', title: 'Two' },
  { url: 'https://example.com/b', title: '' },
], 5)
assert.deepEqual(invalidSources.sources, [
  { url: 'https://example.com/a', title: 'One' },
  { url: 'https://example.com/b' },
], 'invalid protocols and duplicates are dropped in order; an empty title is omitted')

// ---- keyed engines direct ----
let captured = null
const keyedRedirects = []
await (async () => {
  mockFetch((url, init) => {
    captured = { url: url.toString(), init }
    keyedRedirects.push(init.redirect)
    if (url.hostname === 'api.exa.ai') return json({ results: [null, 'junk', { url: 'https://exa.example/1', title: 'Exa hit', highlights: ['Exa snippet'], publishedDate: '2026-12-10' }] })
    if (url.hostname === 'api.tavily.com') return json({ results: [{ url: 'https://tavily.example/1', title: 'Tavily hit', content: 'Tavily content' }] })
    if (url.hostname === 'api.search.brave.com') return json({ web: { results: [{ url: 'https://brave.example/1', title: 'Brave <strong>hit</strong>', description: '<strong>Brave</strong> snippet &amp; more', page_age: '2026-12-11' }] } })
    if (url.hostname === 'qianfan.baidubce.com') {
      const body = JSON.parse(init.body)
      if (body.messages[0].content === 'baidu-api-error') return json({ code: 216003, message: 'Authentication error', request_id: 'req-error' })
      return json({
        request_id: 'req-baidu',
        references: [
          { id: 1, title: 'Baidu hit', url: 'https://baidu.example/1', snippet: 'Baidu snippet', content: 'Baidu long content', date: '2026-12-13', type: 'web' },
          { id: 2, title: 'Baidu fallback', url: 'https://baidu.example/2', content: 'Baidu content fallback', date: '2026-12-14', type: 'web' },
          { id: 3, title: 'Baidu image', url: 'https://baidu.example/image', type: 'image' },
        ],
      })
    }
    throw new Error('unexpected ' + url)
  })
  const exa = await engines.runEngine('exa', { query: 'q', maxResults: 5, recency: 'week' }, { key: 'k-exa' })
  assert.equal(captured.url, 'https://api.exa.ai/search')
  assert.equal(captured.init.headers.authorization, 'Bearer k-exa')
  const exaBody = JSON.parse(captured.init.body)
  assert.equal(exaBody.numResults, 5)
  assert.ok(exaBody.startPublishedDate)
  assert.equal(exaBody.contents.highlights, true, 'current Exa highlights request')
  assert.equal(exa.sources.length, 1, 'malformed result entries are ignored')
  assert.equal(exa.sources[0].url, 'https://exa.example/1')
  assert.equal(exa.sources[0].snippet, 'Exa snippet')
  assert.equal(exa.sources[0].publishedAt, '2026-12-10')

  const tavily = await engines.runEngine('tavily', { query: 'q', maxResults: 3, recency: 'day' }, { key: 'k-tv' })
  assert.equal(captured.init.headers.authorization, 'Bearer k-tv')
  const tavilyDay = JSON.parse(captured.init.body)
  assert.equal(tavilyDay.time_range, 'day')
  assert.equal(tavilyDay.filter_by_published_date, true, 'day recency drops undated results')
  assert.equal(tavilyDay.include_published_date, true)
  assert.equal(tavily.sources[0].snippet, 'Tavily content')
  const tavilyWeek = await engines.runEngine('tavily', { query: 'q', maxResults: 3, recency: 'week' }, { key: 'k-tv' })
  const tavilyWeekBody = JSON.parse(captured.init.body)
  assert.equal(tavilyWeekBody.time_range, 'week')
  assert.equal(tavilyWeekBody.filter_by_published_date, true, 'week recency stays strict')
  assert.equal(tavilyWeek.sources[0].url, 'https://tavily.example/1')
  for (const recency of ['month', 'year']) {
    const tavilyWide = await engines.runEngine('tavily', { query: 'q', maxResults: 3, recency }, { key: 'k-tv' })
    const tavilyWideBody = JSON.parse(captured.init.body)
    assert.equal(tavilyWideBody.time_range, recency)
    assert.equal(tavilyWideBody.include_published_date, true)
    assert.equal(tavilyWideBody.filter_by_published_date, undefined, `${recency} recency keeps undated results`)
    assert.equal(tavilyWide.sources[0].url, 'https://tavily.example/1')
  }
  await engines.runEngine('tavily', { query: 'q', maxResults: 1 }, { key: 'k-tv' })
  const tavilyNoRecency = JSON.parse(captured.init.body)
  assert.equal(tavilyNoRecency.time_range, undefined)
  assert.equal(tavilyNoRecency.filter_by_published_date, undefined)

  const brave = await engines.runEngine('brave', { query: 'q', maxResults: 4, recency: 'week' }, { key: 'k-br' })
  assert.equal(captured.url.includes('freshness=pw'), true)
  assert.equal(captured.url.includes('text_decorations=false'), true)
  assert.equal(captured.init.headers['x-subscription-token'], 'k-br')
  assert.equal(brave.sources[0].title, 'Brave hit', 'Brave decoration markup is removed')
  assert.equal(brave.sources[0].snippet, 'Brave snippet & more', 'Brave decoration markup and entities are cleaned')
  assert.equal(brave.sources[0].publishedAt, '2026-12-11')

  const baidu = await engines.runEngine('baidu', { query: '中文 query', maxResults: 4, recency: 'week' }, { key: 'k-bd' })
  assert.equal(captured.url, 'https://qianfan.baidubce.com/v2/ai_search/web_search')
  assert.equal(captured.init.method, 'POST')
  assert.equal(captured.init.headers.authorization, 'Bearer k-bd')
  const baiduBody = JSON.parse(captured.init.body)
  assert.deepEqual(baiduBody.messages, [{ role: 'user', content: '中文 query' }])
  assert.equal(baiduBody.search_source, 'baidu_search_v2')
  assert.deepEqual(baiduBody.resource_type_filter, [{ type: 'web', top_k: 4 }])
  assert.match(baiduBody.search_filter.range.page_time.gte, /^\d{4}-\d{2}-\d{2}$/)
  assert.match(baiduBody.search_filter.range.page_time.lt, /^\d{4}-\d{2}-\d{2}$/)
  assert.equal(baidu.sources.length, 2, 'image references are ignored')
  assert.equal(baidu.sources[0].url, 'https://baidu.example/1')
  assert.equal(baidu.sources[0].snippet, 'Baidu snippet')
  assert.equal(baidu.sources[0].publishedAt, '2026-12-13')
  assert.equal(baidu.sources[1].snippet, 'Baidu content fallback')

  const baiduNoRecency = await engines.runEngine('baidu', { query: 'plain', maxResults: 2 }, { key: 'k-bd' })
  assert.equal(JSON.parse(captured.init.body).search_filter, undefined)
  assert.equal(baiduNoRecency.sources.length, 2)
  await assert.rejects(
    () => engines.runEngine('baidu', { query: 'baidu-api-error', maxResults: 2 }, { key: 'k-bd' }),
    /Baidu API error: Authentication error/,
  )
  assert.equal(keyedRedirects.length, 10)
  assert.ok(keyedRedirects.every((mode) => mode === 'error'), 'keyed engines never follow redirects')
})()

// Malformed payload shapes and entries do not throw: they produce empty or partial results.
mockFetch(() => json({ results: 'not-an-array', web: null, references: 'not-an-array' }))
for (const id of ['exa', 'tavily', 'brave', 'baidu']) {
  const malformed = await engines.runEngine(id, { query: 'q', maxResults: 3 }, { key: 'k-malformed' })
  assert.deepEqual(malformed.sources, [], `${id}: malformed result lists are ignored`)
}

// Baidu participates in the normal keyed runtime and key resolution.
process.env.BAIDU_API_KEY = 'env-baidu-key'
mockFetch((url, init) => {
  if (url.hostname === 'qianfan.baidubce.com') return json({ references: [{ title: 'Baidu live', url: 'https://baidu.example/live', snippet: 'live', type: 'web' }] })
  throw new Error('unexpected ' + url)
})
const baiduRuntime = search.createSearchRuntime({ get: () => undefined, logger: { warn() {} } }, { engines: ['baidu'], cacheTtlSeconds: 0 })
const baiduLive = await baiduRuntime.search('中文搜索', { maxResults: 2 })
assert.equal(baiduLive.sources[0].url, 'https://baidu.example/live')
delete process.env.BAIDU_API_KEY

// ---- runtime fallback, keys, cache, cooldown ----
delete process.env.EXA_API_KEY
delete process.env.TAVILY_API_KEY
delete process.env.BRAVE_API_KEY
process.env.EXA_API_KEY = 'env-exa-key'
const fetchLog = []
mockFetch((url, init) => {
  fetchLog.push(`${init.method ?? 'GET'} ${url.hostname}${url.pathname}${url.search}`)
  if (url.hostname === 'api.exa.ai') return json({ results: [{ url: 'https://exa.example/live', title: 'Live Exa', highlights: ['h'], publishedDate: '2026-12-12' }] })
  if (url.hostname === 'lite.duckduckgo.com') return html('service unavailable', 503)
  if (url.hostname === 'www.bing.com') return html(bingHtml)
  throw new Error('unexpected ' + url)
})
const runtime = search.createSearchRuntime({ get: () => undefined, logger: { warn() {} } }, { engines: ['exa', 'ddg', 'bing'], cacheTtlSeconds: 300 })
const r1 = await runtime.search('first query', { maxResults: 5, recency: 'week' })
assert.equal(r1.sources[0].url, 'https://exa.example/live')
assert.equal(fetchLog.length, 1)
const r2 = await runtime.search('first query', { maxResults: 5, recency: 'week' })
assert.equal(r2.sources[0].url, 'https://exa.example/live')
assert.equal(fetchLog.length, 1, 'cache hit must not refetch')
assert.equal(fetchLog[0].startsWith('POST api.exa.ai/search'), true)

// remove key: Exa skipped, ddg fails, bing succeeds; ddg then cools down
delete process.env.EXA_API_KEY
fetchLog.length = 0
const r3 = await runtime.search('bing result', { maxResults: 5 })
assert.equal(r3.sources[0].url, bingTarget)
assert.equal(fetchLog.some((line) => line.includes('api.exa.ai')), false)
assert.equal(fetchLog.filter((line) => line.includes('lite.duckduckgo.com')).length, 2, 'ddg retries once before falling back')
assert.equal(fetchLog.filter((line) => line.includes('www.bing.com')).length, 1)
fetchLog.length = 0
const r4 = await runtime.search('bing result again', { maxResults: 5 })
assert.equal(r4.sources[0].url, bingTarget)
assert.equal(fetchLog.some((line) => line.includes('lite.duckduckgo.com')), false, 'ddg should be cooling down')
assert.equal(fetchLog.filter((line) => line.includes('www.bing.com')).length, 1)

// all failing engines report a concise failure
mockFetch((url) => html('bad gateway', 502))
const broken = search.createSearchRuntime({ get: () => undefined, logger: { warn() {} } }, { engines: ['ddg'], cacheTtlSeconds: 0 })
await assert.rejects(() => broken.search('will fail', {}), /search failed \(ddg: DuckDuckGo API error \(HTTP 502\)\)/)

// a keyed 401 cools that engine down; the next query falls back without calling it
process.env.EXA_API_KEY = 'broken-key'
fetchLog.length = 0
mockFetch((url) => {
  fetchLog.push(url.hostname + url.pathname)
  if (url.hostname === 'api.exa.ai') return json({ error: 'invalid key' }, 401)
  if (url.hostname === 'lite.duckduckgo.com') return html('rate limited', 429)
  if (url.hostname === 'www.bing.com') return html(bingHtml)
  throw new Error('unexpected ' + url)
})
const keyedRuntime = search.createSearchRuntime({ get: () => undefined, logger: { warn() {} } }, { engines: ['exa', 'ddg', 'bing'], cacheTtlSeconds: 0 })
const fallback = await keyedRuntime.search('bing result', { maxResults: 4 })
assert.equal(fallback.sources[0].url, bingTarget)
assert.equal(fetchLog.filter((line) => line.startsWith('api.exa.ai')).length, 1)
assert.equal(fetchLog.filter((line) => line.startsWith('lite.duckduckgo.com')).length, 2)
fetchLog.length = 0
await keyedRuntime.search('bing result again', { maxResults: 4 })
assert.equal(fetchLog.some((line) => line.startsWith('api.exa.ai')), false, 'exa should be cooling down')
assert.equal(fetchLog.some((line) => line.startsWith('lite.duckduckgo.com')), false, 'ddg should be cooling down')
assert.equal(fetchLog.filter((line) => line.startsWith('www.bing.com')).length, 1)
delete process.env.EXA_API_KEY

// When every configured engine is cooling down, the next search retries the order instead of failing immediately.
process.env.EXA_API_KEY = 'retry-after-cooldown-key'
let singleEngineAttempts = 0
mockFetch((url) => {
  singleEngineAttempts += 1
  if (url.hostname === 'api.exa.ai') return json({ error: 'invalid key' }, 401)
  throw new Error('unexpected ' + url)
})
const singleEngineRuntime = search.createSearchRuntime({ get: () => undefined, logger: { warn() {} } }, { engines: ['exa'], cacheTtlSeconds: 0 })
await assert.rejects(() => singleEngineRuntime.search('all cooling one', {}), /search failed/)
await assert.rejects(() => singleEngineRuntime.search('all cooling two', {}), /search failed/)
assert.equal(singleEngineAttempts, 2, 'an all-cooling order is retried on the next search')
delete process.env.EXA_API_KEY

// invalid environment keys are skipped before they can reach a header or error text
process.env.EXA_API_KEY = 'SECRET_MARKER_12345\nLEAK'
const malformedRuntime = search.createSearchRuntime({ get: () => undefined, logger: { warn() {} } }, { engines: ['exa'], cacheTtlSeconds: 0 })
let malformedError = null
try { await malformedRuntime.search('secret probe', {}) } catch (error) { malformedError = error }
assert.ok(malformedError instanceof Error)
assert.match(malformedError.message, /search failed \(exa: no API key\)/)
assert.equal(malformedError.message.includes('SECRET_MARKER'), false)
delete process.env.EXA_API_KEY

// replacing a credential invalidates both cooldowns and cached answers
process.env.EXA_API_KEY = 'fresh-exa-key'
const invalidationFetches = []
mockFetch((url) => {
  invalidationFetches.push(url.hostname)
  if (url.hostname === 'api.exa.ai') {
    return json({ results: [{ url: 'https://exa.example/new', title: 'New credential result', highlights: ['h'] }] })
  }
  throw new Error('unexpected ' + url)
})
keyedRuntime.invalidate()
const afterInvalidate = await keyedRuntime.search('bing result', { maxResults: 4 })
assert.equal(afterInvalidate.sources[0].url, 'https://exa.example/new')
assert.equal(invalidationFetches.filter((host) => host === 'api.exa.ai').length, 1)
delete process.env.EXA_API_KEY

let cacheFetches = 0
mockFetch(() => { cacheFetches += 1; return html(ddgHtml) })
const cacheInvalidationRuntime = search.createSearchRuntime({ get: () => undefined, logger: { warn() {} } }, { engines: ['ddg'], cacheTtlSeconds: 300 })
await cacheInvalidationRuntime.search('cached check', {})
await cacheInvalidationRuntime.search('cached check', {})
assert.equal(cacheFetches, 1)
cacheInvalidationRuntime.invalidate()
await cacheInvalidationRuntime.search('cached check', {})
assert.equal(cacheFetches, 2)

// the credential center wins over the environment; cacheTtlSeconds: 0 disables caching
process.env.EXA_API_KEY = 'env-key-ignored'
const credentialFetches = []
mockFetch((url, init) => {
  credentialFetches.push(init.headers.authorization)
  return json({ results: [{ url: 'https://exa.example/cred', title: 'Credential hit', highlights: ['h'] }] })
})
const credentialRuntime = search.createSearchRuntime({
  get: (name) => name === 'credentials'
    ? { async resolve(key) { return key === 'EXA_API_KEY' ? { value: 'credential-key' } : undefined } }
    : undefined,
  logger: { warn() {} },
}, { engines: ['exa'], cacheTtlSeconds: 0 })
await credentialRuntime.search('credential query', {})
await credentialRuntime.search('credential query', {})
assert.deepEqual(credentialFetches, ['Bearer credential-key', 'Bearer credential-key'])
delete process.env.EXA_API_KEY

// When a credential service exists it is authoritative; direct process.env reads are only the service-less fallback.
process.env.EXA_API_KEY = 'env-exported-after-launch'
let serviceFallbackFetches = 0
mockFetch(() => {
  serviceFallbackFetches += 1
  return json({ results: [{ url: 'https://exa.example/unexpected', title: 'Unexpected', highlights: ['h'] }] })
})
const serviceWithoutKey = search.createSearchRuntime({
  get: (name) => name === 'credentials' ? { async resolve() { return undefined } } : undefined,
  logger: { warn() {} },
}, { engines: ['exa'], cacheTtlSeconds: 0 })
await assert.rejects(() => serviceWithoutKey.search('late env key', {}), /search failed \(exa: no API key\)/)
assert.equal(serviceFallbackFetches, 0, 'a live credential service owns environment resolution')
const serviceWithInvalidKey = search.createSearchRuntime({
  get: (name) => name === 'credentials' ? { async resolve() { return { value: 'not a header-safe key' } } } : undefined,
  logger: { warn() {} },
}, { engines: ['exa'], cacheTtlSeconds: 0 })
await assert.rejects(() => serviceWithInvalidKey.search('invalid credential', {}), /search failed \(exa: no API key\)/)
assert.equal(serviceFallbackFetches, 0)
delete process.env.EXA_API_KEY

// engine list validation and numeric configuration defaults
const normalizedRuntime = search.createSearchRuntime({ get: () => undefined, logger: { warn() {} } }, {
  engines: [' nope ', 'EXA', 'exa', 3, 'ddg'],
  cacheTtlSeconds: null,
})
assert.deepEqual(normalizedRuntime.engines, ['exa', 'ddg'])
assert.equal(normalizedRuntime.cacheTtlSeconds, 300)
assert.deepEqual(search.createSearchRuntime({ get: () => undefined, logger: { warn() {} } }, { engines: [] }).engines, [...engines.ENGINE_IDS])

// caller cancellation propagates immediately with the caller's reason
mockFetch((url, init) => new Promise((resolve, reject) => {
  init.signal.addEventListener('abort', () => reject(init.signal.reason ?? new Error('aborted')), { once: true })
}))
const cancelRuntime = search.createSearchRuntime({ get: () => undefined, logger: { warn() {} } }, { engines: ['ddg'], cacheTtlSeconds: 0 })
const cancelController = new AbortController()
const pending = cancelRuntime.search('never returns', {}, cancelController.signal)
const cancelReason = new Error('caller cancelled')
cancelController.abort(cancelReason)
await assert.rejects(pending, (error) => error === cancelReason)

// provider registration shape
const provider = search.createSearchProvider(runtime)
assert.equal(provider.id, 'quick-search')
assert.equal(provider.title, 'Quick Search')
assert.equal(provider.available(), true)
assert.equal(typeof provider.search, 'function')
assert.equal(provider.description.en.includes('DuckDuckGo'), true)
assert.equal(provider.description.en.includes('Baidu'), true)
let providerCall = null
const providerStub = search.createSearchProvider({
  engines: ['ddg'],
  search: async (query, options, signal) => {
    providerCall = { query, options, signal }
    return { sources: [], truncated: false }
  },
})
const providerSignal = new AbortController().signal
await providerStub.search({ query: 'max check', maxResults: 7, llmProvider: 'deepseek-official' }, providerSignal)
assert.equal(providerCall.query, 'max check')
assert.equal(providerCall.options.maxResults, 7)
assert.equal(providerCall.signal, providerSignal)
assert.equal(providerStub.available(), true)

// ---- tools ----
const quick = quickMod.createQuickSearchTool({
  async search(query, options, signal) {
    captured = { query, options, hasSignal: signal instanceof AbortSignal }
    return { sources: [{ url: 'https://a.example/1', title: 'A result', snippet: 'Snippet A' }], truncated: false }
  },
})
assert.equal(quick.name, 'quick_search')
assert.equal(quick.host, 'independent')
const qValue = await quick.execute({ query: 'hello', recency: 'week' }, { signal: new AbortController().signal })
assert.equal(captured.query, 'hello')
assert.equal(captured.options.recency, 'week')
assert.equal(captured.options.maxResults, 5)
await quick.execute({ query: 'hello', maxResults: 9 }, { signal: new AbortController().signal })
assert.equal(captured.options.maxResults, 9)
await quick.execute({ query: 'hello', maxResults: 99 }, { signal: new AbortController().signal })
assert.equal(captured.options.maxResults, 10)
assert.equal(qValue.text.includes('Recent web results (week)'), true)
assert.equal(qValue.text.includes('https://a.example/1'), true)
assert.equal(qValue.text.includes('External content'), true)
const qRendered = quick.output.render({}, qValue)
assert.deepEqual(qRendered, [{ type: 'text', text: qValue.text }])
await assert.rejects(() => quick.execute({ query: 'x', recency: 'hour' }, { signal: new AbortController().signal }), /recency must be one of/)

mockFetch((url) => {
  if (url.hostname === 'geocoding-api.open-meteo.com') return json({ results: [{ name: 'Livorno', admin1: 'Tuscany', country: 'Italy', latitude: 43.55, longitude: 10.31 }] })
  if (url.hostname === 'api.open-meteo.com') return json({
    timezone: 'Europe/Rome',
    current: { time: '2026-12-17T14:00', temperature_2m: 14.2, apparent_temperature: 13.1, relative_humidity_2m: 65, weather_code: 2, wind_speed_10m: 8.4, precipitation: 0 },
    daily: { time: ['2026-12-17', '2026-12-18'], weather_code: [2, 61], temperature_2m_max: [15.2, 13.4], temperature_2m_min: [7.1, 8.2], precipitation_probability_max: [10, 70] },
  })
  throw new Error('unexpected ' + url)
})
const weather = weatherMod.createWeatherTool()
assert.equal(weather.name, 'weather')
const wValue = await weather.execute({ location: 'Livorno', days: 2 }, { signal: new AbortController().signal })
assert.equal(wValue.text.includes('Weather for Livorno, Tuscany, Italy'), true)
assert.equal(wValue.text.includes('partly cloudy'), true)
assert.equal(wValue.text.includes('2026-12-18: 8.2°C to 13.4°C, slight rain, precipitation chance 70%'), true)
mockFetch(() => json({ results: [] }))
await assert.rejects(() => weather.execute({ location: 'Nowhere', days: 1 }, { signal: new AbortController().signal }), /location not found/)

let nullWeatherUrl = ''
mockFetch((url) => {
  if (url.hostname === 'geocoding-api.open-meteo.com') return json({ results: [{ name: 'Nulltown', latitude: 0, longitude: 0 }] })
  if (url.hostname === 'api.open-meteo.com') {
    nullWeatherUrl = url.toString()
    return json({
      timezone: 'UTC',
      current: { time: null, temperature_2m: null, apparent_temperature: null, relative_humidity_2m: null, weather_code: null, wind_speed_10m: null, precipitation: null },
      daily: { time: ['2026-12-17'], weather_code: [null], temperature_2m_max: [null], temperature_2m_min: [null], precipitation_probability_max: [null] },
    })
  }
  throw new Error('unexpected ' + url)
})
const nullWeather = await weather.execute({ location: 'Nulltown', days: null }, { signal: new AbortController().signal })
assert.match(nullWeather.text, /n\/a/)
assert.match(nullWeather.text, /unknown conditions/)
assert.equal(nullWeather.text.includes('0.0°C'), false, 'missing measurements are not rendered as zero')
assert.equal(nullWeather.text.includes('clear sky'), false, 'a missing weather code is not rendered as clear sky')
assert.equal(new URL(nullWeatherUrl).searchParams.get('forecast_days'), '3', 'null days uses the default')

mockFetch((url) => {
  if (url.hostname === 'geocoding-api.open-meteo.com') return json({ results: [{ name: 'Bad', latitude: 0, longitude: 0 }] })
  return json({ current: {}, daily: { time: 'not-an-array' } })
})
await assert.rejects(() => weather.execute({ location: 'Bad', days: 1 }, { signal: new AbortController().signal }), /incomplete forecast/)

// ---- scholar ----
const workMain = {
  id: 'https://openalex.org/W111', doi: 'https://doi.org/10.1234/test.1', title: 'Main Work', publication_year: 2024,
  authorships: [{ author: { display_name: 'Alice Author' } }], cited_by_count: 10,
  primary_location: { source: { display_name: 'Journal of Tests' }, landing_page_url: 'https://example.com/main' },
  referenced_works: ['https://openalex.org/W222', 'https://openalex.org/W333'],
}
const ref222 = { id: 'https://openalex.org/W222', doi: 'https://doi.org/10.1234/ref.2', title: 'Reference Two', publication_year: 2020, authorships: [], cited_by_count: 5 }
const ref333 = { id: 'https://openalex.org/W333', title: 'Reference Three', publication_year: 2021, authorships: [], cited_by_count: 1 }
const cite999 = { id: 'https://openalex.org/W999', doi: 'https://doi.org/10.1234/cite.9', title: 'Citing Paper', publication_year: 2026, authorships: [{ author: { display_name: 'Jane Doe' } }], cited_by_count: 3, primary_location: { source: { display_name: 'Journal of Citations' } } }
const cite1000 = { id: 'https://openalex.org/W1000', title: 'Second Citing Paper', publication_year: 2025, authorships: [], cited_by_count: 1 }
let lastScholarUrl = ''
mockFetch((url) => {
  lastScholarUrl = url.toString()
  if (url.pathname === '/works/https://doi.org/10.1234/test.1') return json(workMain)
  if (url.pathname === '/works' && url.searchParams.get('filter') === 'cites:W111') return json({ results: [cite999, cite1000] })
  if (url.pathname === '/works' && url.searchParams.get('filter')?.startsWith('openalex:')) return json({ results: [ref333, ref222] })
  if (url.pathname === '/works' && url.searchParams.get('search') === 'Main Work') return json({ results: [workMain] })
  if (url.pathname === '/works' && url.searchParams.get('search') === 'Missing') return json({ results: [] })
  throw new Error('unexpected ' + url)
})
const scholar = scholarMod.createScholarTool()
assert.equal(scholar.name, 'scholar')
const citeOut = await scholar.execute({ action: 'citations', work: '10.1234/test.1', limit: 5 }, { signal: new AbortController().signal })
assert.equal(citeOut.text.includes('Papers citing "Main Work" (2024) - https://doi.org/10.1234/test.1'), true)
assert.equal(citeOut.text.includes('Citing Paper (2026) - Jane Doe - Journal of Citations - cited by 3'), true)
assert.equal(citeOut.text.includes('https://doi.org/10.1234/cite.9'), true)
assert.equal(new URL(lastScholarUrl).searchParams.get('sort'), 'cited_by_count:desc')
const limitedCites = await scholar.execute({ action: 'citations', work: '10.1234/test.1', limit: 1 }, { signal: new AbortController().signal })
assert.equal(limitedCites.text.includes('Citing Paper'), true)
assert.equal(limitedCites.text.includes('Second Citing Paper'), false, 'citations honor the requested limit even if the upstream returns more')
const prefixedDoi = await scholar.execute({ action: 'citations', work: 'doi:10.1234/test.1', limit: 2 }, { signal: new AbortController().signal })
assert.equal(prefixedDoi.text.includes('Citing Paper'), true)
const refOut = await scholar.execute({ action: 'references', work: 'https://doi.org/10.1234/test.1', limit: 5 }, { signal: new AbortController().signal })
assert.equal(refOut.text.includes('Reference Two (2020)'), true)
assert.equal(refOut.text.includes('Reference Three (2021)'), true)
assert.ok(refOut.text.indexOf('Reference Two') < refOut.text.indexOf('Reference Three'), 'reference order preserved')
const titleOut = await scholar.execute({ action: 'citations', work: 'Main Work', limit: 2 }, { signal: new AbortController().signal })
assert.equal(titleOut.text.includes('Citing Paper'), true)
await assert.rejects(() => scholar.execute({ action: 'citations', work: 'https://doi.org/10.1234/%E0%A4%A' }, { signal: new AbortController().signal }), /scholar: DOI URL contains malformed percent-encoding/)
await assert.rejects(() => scholar.execute({ action: 'citations', work: 'Missing' }, { signal: new AbortController().signal }), /no OpenAlex work matched/)
await assert.rejects(() => scholar.execute({ action: 'nope', work: 'x' }, { signal: new AbortController().signal }), /action must be/)

// ---- index apply: provider + tools + collision + disabled ----
function makeCtx(options = {}) {
  const state = { providers: [], tools: new Map(), mutations: [], warns: [], injectCalls: [], webRoutes: new Map() }
  const web = {
    config: {
      searchProvider: { get: () => options.searchProvider ?? 'ddg' },
      fetchProvider: { get: () => options.fetchProvider ?? 'fs-quality-fetch' },
    },
    registerSearchProvider(provider) { state.providers.push(provider); return () => {} },
  }
  const tools = {
    get(name) { return state.tools.get(name) ?? options.existing?.[name] },
    register(definition) { state.tools.set(definition.name, definition); return () => {} },
  }
  const ctx = {
    web, tools, logger: { warn: (message) => state.warns.push(String(message)), info() {} },
    webServer: {
      register(route) { state.webRoutes.set(route.path, route); return () => state.webRoutes.delete(route.path) },
    },
    effect(fn) { return fn() },
    inject(deps, callback) { state.injectCalls.push(deps); if (deps.includes('settings')) callback({ settings: { mutate: async (ns, ops) => { state.mutations.push({ ns, ops }) } } }) },
    get(name) { return name === 'credentials' ? options.credentials : undefined },
  }
  return { ctx, state }
}
{
  const { ctx, state } = makeCtx()
  indexMod.apply(ctx, { engines: ['exa', 'ddg', 'bing'], cacheTtlSeconds: 60, disabledTools: [] })
  assert.equal(state.providers.length, 1)
  assert.equal(state.providers[0].id, 'quick-search')
  assert.equal(state.webRoutes.get('/api/dsh-search')?.kind, 'prefix')
  assert.deepEqual([...state.tools.keys()].sort(), ['quick_search', 'scholar', 'weather'])
  assert.equal(state.mutations.length, 0, 'activation never rewrites profile configuration')
  const def = state.tools.get('quick_search')
  assert.equal(def.parameters.required[0], 'query')
}
{
  const { ctx, state } = makeCtx({ searchProvider: 'quick-search', fetchProvider: 'http' })
  indexMod.apply(ctx, { disabledTools: ['weather', 'scholar'] })
  assert.deepEqual([...state.tools.keys()], ['quick_search'])
}
{
  const existing = { weather: { name: 'weather' } }
  const { ctx, state } = makeCtx({ searchProvider: 'deepseek-official', fetchProvider: 'http', existing })
  indexMod.apply(ctx, {})
  assert.equal(state.tools.has('weather'), false)
  assert.ok(state.warns.some((line) => line.includes('tool "weather" is already registered')))
}
globalThis.fetch = realFetch

// ---- real HTTP transport: body cap and deadline ----
const http = await import('node:http')
const httpMod = await import(base + 'lib/http.js')
const slowServer = http.createServer((req, res) => {
  res.write('x'.repeat(100))
  setTimeout(() => { if (!res.writableEnded) res.end('y'.repeat(100)) }, 500)
})
await new Promise((resolve) => slowServer.listen(0, '127.0.0.1', resolve))
const slowPort = slowServer.address().port
try {
  const capped = await httpMod.request(`http://127.0.0.1:${slowPort}/`, { maxBytes: 25 })
  assert.equal(capped.ok, true)
  assert.equal(capped.text.length, 25)
  await assert.rejects(() => httpMod.request(`http://127.0.0.1:${slowPort}/`, { timeoutMs: 40 }), /request timed out after 40 ms/)
} finally {
  slowServer.closeAllConnections?.()
  await new Promise((resolve) => slowServer.close(resolve))
}
console.log('search unit tests: all assertions passed')
