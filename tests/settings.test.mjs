import assert from 'node:assert/strict'
import http from 'node:http'
import { once } from 'node:events'

const indexMod = await import('../index.js')
const settingsMod = await import('../lib/settings.js')
assert.deepEqual(indexMod.inject, ['web', 'tools', 'webServer'])

function createCredentialStore() {
  const stored = new Map()
  return {
    stored,
    async describe(ref) {
      if (stored.has(ref)) {
        const value = stored.get(ref)
        return { configured: true, source: 'file', writable: true, masked: `••••${value.slice(-4)}` }
      }
      const env = process.env[ref]
      if (typeof env === 'string' && env.trim().length > 0) return { configured: true, source: 'env', writable: true }
      return { configured: false, writable: true }
    },
    async set(ref, value) {
      assert.equal(typeof value, 'string')
      stored.set(ref, value)
    },
    async unset(ref) { stored.delete(ref) },
  }
}

function makeHarness({ credentials, config, existing }) {
  const state = { providers: [], tools: new Map(), routes: new Map(), warnings: [], disposers: [] }
  const ctx = {
    logger: { warn: (message) => state.warnings.push(String(message)), info() {} },
    web: {
      registerSearchProvider(provider) {
        state.providers.push(provider)
        return () => {
          const index = state.providers.indexOf(provider)
          if (index >= 0) state.providers.splice(index, 1)
        }
      },
    },
    tools: {
      get(name) { return state.tools.get(name) ?? existing?.[name] },
      register(definition) { state.tools.set(definition.name, definition); return () => state.tools.delete(definition.name) },
    },
    webServer: {
      register(route) { state.routes.set(route.path, route); return () => state.routes.delete(route.path) },
    },
    effect(fn) {
      const dispose = fn()
      if (typeof dispose === 'function') state.disposers.push(dispose)
      return dispose
    },
    get(name) { return name === 'credentials' ? credentials : undefined },
  }
  indexMod.apply(ctx, config)
  return state
}

async function start(state) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    const route = state.routes.get('/api/dsh-search')
    if (route?.kind !== 'prefix' || !url.pathname.startsWith(route.path)) {
      res.writeHead(404)
      res.end('missing')
      return
    }
    const peer = req.headers['x-test-principal'] === 'guest'
      ? { principal: { kind: 'guest' } }
      : { principal: { kind: 'owner' } }
    Promise.resolve(route.handler(req, res, peer)).catch((error) => {
      if (!res.writableEnded) {
        res.writeHead(500)
        res.end(String(error))
      }
    })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return { server, base: `http://127.0.0.1:${server.address().port}/api/dsh-search` }
}

async function request(base, path, { method = 'GET', body, raw, principal } = {}) {
  const init = { method, headers: { accept: 'application/json' } }
  if (principal !== undefined) init.headers['x-test-principal'] = principal
  if (raw !== undefined) {
    init.headers['content-type'] = 'application/json'
    init.body = raw
  } else if (body !== undefined) {
    init.headers['content-type'] = 'application/json'
    init.body = JSON.stringify(body)
  }
  const response = await fetch(`${base}${path}`, init)
  let payload = null
  try { payload = await response.json() } catch { payload = null }
  return { status: response.status, headers: response.headers, payload }
}

const previousExa = process.env.EXA_API_KEY
const previousTavily = process.env.TAVILY_API_KEY
const previousBrave = process.env.BRAVE_API_KEY
const previousBaidu = process.env.BAIDU_API_KEY
process.env.EXA_API_KEY = 'test-env-exa-00000000'
delete process.env.TAVILY_API_KEY
delete process.env.BRAVE_API_KEY
delete process.env.BAIDU_API_KEY

try {
  const credentials = createCredentialStore()
  const state = makeHarness({
    credentials,
    config: { engines: ['brave', 'ddg', 'bing'], cacheTtlSeconds: 120, disabledTools: ['weather'] },
  })
  assert.equal(state.routes.get('/api/dsh-search')?.kind, 'prefix')
  const { server, base } = await start(state)

  let response = await request(base, '/settings', { principal: 'guest' })
  assert.equal(response.status, 403)
  assert.equal(response.payload.error, 'owner-only')
  assert.equal(JSON.stringify(response.payload).includes('test-env-exa-00000000'), false)
  response = await request(base, '/settings/keys/tavily', {
    method: 'PUT', principal: 'guest', body: { value: 'guest-test-key' },
  })
  assert.equal(response.status, 403)
  assert.equal(credentials.stored.has('TAVILY_API_KEY'), false, 'a non-owner cannot save a key')
  response = await request(base, '/settings')
  assert.equal(response.status, 200)
  assert.equal(response.payload.ok, true)
  assert.equal(response.payload.credentialCenter, true)
  assert.deepEqual(response.payload.engines, ['brave', 'ddg', 'bing'])
  assert.deepEqual(response.payload.allEngines, ['exa', 'tavily', 'brave', 'baidu', 'ddg', 'bing'])
  assert.equal(response.payload.cacheTtlSeconds, 120)
  assert.deepEqual(response.payload.tools, [
    { name: 'quick_search', enabled: true },
    { name: 'weather', enabled: false },
    { name: 'scholar', enabled: true },
  ])
  const exaBefore = response.payload.providers.find((provider) => provider.id === 'exa')
  const tavilyBefore = response.payload.providers.find((provider) => provider.id === 'tavily')
  const baiduBefore = response.payload.providers.find((provider) => provider.id === 'baidu')
  assert.deepEqual(exaBefore, { id: 'exa', name: 'Exa', env: 'EXA_API_KEY', configured: true, source: 'env', masked: null, usable: true })
  assert.deepEqual(tavilyBefore, { id: 'tavily', name: 'Tavily', env: 'TAVILY_API_KEY', configured: false, source: null, masked: null, usable: false })
  assert.deepEqual(baiduBefore, { id: 'baidu', name: 'Baidu', env: 'BAIDU_API_KEY', configured: false, source: null, masked: null, usable: false })
  assert.equal(JSON.stringify(response.payload).includes('test-env-exa-00000000'), false, 'never returns an environment value')

  const tavilyKey = 'tvly-test-only-123456'
  response = await request(base, '/settings/keys/tavily', { method: 'PUT', body: { value: tavilyKey } })
  assert.equal(response.status, 200)
  assert.equal(response.payload.ok, true)
  assert.equal(response.payload.provider.id, 'tavily')
  assert.equal(response.payload.provider.configured, true)
  assert.equal(response.payload.provider.source, 'file')
  assert.ok(response.payload.provider.masked.endsWith('3456'))
  assert.notEqual(response.payload.provider.masked, tavilyKey)
  assert.equal(JSON.stringify(response.payload).includes(tavilyKey), false, 'never echoes a submitted key')
  assert.equal(credentials.stored.get('TAVILY_API_KEY'), tavilyKey)

  response = await request(base, '/settings/keys/exa', { method: 'PUT', body: { value: 'exa-test-only-abcdef' } })
  assert.equal(response.status, 200)
  assert.equal(response.payload.provider.source, 'file', 'a stored key overrides an environment fallback')
  assert.equal(JSON.stringify(response.payload).includes('exa-test-only-abcdef'), false)
  assert.equal(credentials.stored.get('EXA_API_KEY'), 'exa-test-only-abcdef')

  response = await request(base, '/settings')
  let exaAfter = response.payload.providers.find((provider) => provider.id === 'exa')
  assert.equal(exaAfter.source, 'file')
  assert.ok(exaAfter.masked.endsWith('cdef'))
  response = await request(base, '/settings/keys/exa', { method: 'DELETE' })
  assert.equal(response.status, 200)
  assert.equal(response.payload.provider.configured, true)
  assert.equal(response.payload.provider.source, 'env', 'removing the saved key reveals the environment fallback')
  assert.equal(response.payload.provider.masked, null)
  assert.equal(credentials.stored.has('EXA_API_KEY'), false)
  response = await request(base, '/settings/keys/tavily', { method: 'DELETE' })
  assert.equal(response.status, 200)
  assert.equal(response.payload.provider.configured, false)
  assert.equal(response.payload.provider.source, null)

  const baiduKey = 'bce-v3-test-only-baidu-key'
  response = await request(base, '/settings/keys/baidu', { method: 'PUT', body: { value: baiduKey } })
  assert.equal(response.status, 200)
  assert.equal(response.payload.provider.id, 'baidu')
  assert.equal(response.payload.provider.name, 'Baidu')
  assert.equal(response.payload.provider.env, 'BAIDU_API_KEY')
  assert.equal(response.payload.provider.configured, true)
  assert.equal(credentials.stored.get('BAIDU_API_KEY'), baiduKey)
  assert.equal(JSON.stringify(response.payload).includes(baiduKey), false)
  response = await request(base, '/settings/keys/baidu', { method: 'DELETE' })
  assert.equal(response.status, 200)
  assert.equal(response.payload.provider.configured, false)

  // malformed requests and validation never reach a credential write
  response = await request(base, '/settings/keys/exa', { method: 'PUT', body: { value: '   ' } })
  assert.equal(response.status, 400)
  assert.equal(response.payload.error, 'invalid')
  assert.equal(credentials.stored.has('EXA_API_KEY'), false)
  response = await request(base, '/settings/keys/exa', { method: 'PUT', body: { value: 'line\nbreak' } })
  assert.equal(response.status, 400)
  for (const value of ['two words', 'emoji😀key', 'bad\u0085key']) {
    response = await request(base, '/settings/keys/exa', { method: 'PUT', body: { value } })
    assert.equal(response.status, 400, 'non-header-safe keys are rejected before storage')
  }
  response = await request(base, '/settings/keys/exa', { method: 'PUT', body: { value: 'x'.repeat(5000) } })
  assert.equal(response.status, 400)
  response = await request(base, '/settings/keys/exa', { method: 'PUT', raw: '{bad' })
  assert.equal(response.status, 400)
  assert.equal(response.payload.error, 'invalid-json')
  response = await request(base, '/settings/keys/exa', { method: 'PUT', raw: JSON.stringify({ value: 'x'.repeat(9000) }) })
  assert.equal(response.status, 413)
  response = await request(base, '/settings/keys/nope', { method: 'PUT', body: { value: 'x' } })
  assert.equal(response.status, 404)
  assert.equal(response.payload.error, 'not-found')
  response = await request(base, '/settings/keys/exa', { method: 'GET' })
  assert.equal(response.status, 405)
  assert.match(response.headers.get('allow'), /PUT, DELETE/)
  response = await request(base, '/settings', { method: 'POST' })
  assert.equal(response.status, 405)
  assert.match(response.headers.get('allow'), /GET/)
  response = await request(base, '/other')
  assert.equal(response.status, 404)

  for (const value of [tavilyKey, baiduKey, 'exa-test-only-abcdef', 'test-env-exa-00000000']) {
    assert.equal(state.warnings.some((line) => line.includes(value)), false, 'warnings never contain key values')
  }
  assert.equal(state.warnings.some((line) => line.includes('test-env-exa-00000000')), false)

  await new Promise((resolve) => server.close(resolve))

  assert.equal(state.disposers.length, 4, 'provider, two enabled tools and the route are effect-owned')
  for (const dispose of state.disposers.splice(0)) dispose()
  assert.equal(state.providers.length, 0, 'unload removes the search provider')
  assert.equal(state.tools.size, 0, 'unload removes registered tools')
  assert.equal(state.routes.size, 0, 'unload removes the settings route')

  const invalidated = []
  const invalidateState = { routes: new Map() }
  invalidateState.routes.set('/api/dsh-search', {
    kind: 'prefix',
    path: '/api/dsh-search',
    handler: settingsMod.createSettingsHandler({
      ctx: {
        logger: { warn() {} },
        get(name) { return name === 'credentials' ? credentials : undefined },
      },
      runtime: { engines: ['exa'], cacheTtlSeconds: 60, invalidate() { invalidated.push('call') } },
      tools: [],
    }),
  })
  const invalidateServer = await start(invalidateState)
  response = await request(invalidateServer.base, '/settings/keys/exa', { method: 'PUT', body: { value: 'valid-after-invalidate' } })
  assert.equal(response.status, 200)
  assert.equal(invalidated.length, 1, 'saving a key invalidates cached results and cooldowns')
  response = await request(invalidateServer.base, '/settings/keys/exa', { method: 'DELETE' })
  assert.equal(response.status, 200)
  assert.equal(invalidated.length, 2, 'removing a key invalidates too')
  await new Promise((resolve) => invalidateServer.server.close(resolve))

  // Without a credential center, environment keys still show up but setting is unavailable.
  process.env.TAVILY_API_KEY = 'test-env-tavily-00000000'
  const noCenter = makeHarness({ credentials: undefined, config: {} })
  const noCenterServer = await start(noCenter)
  response = await request(noCenterServer.base, '/settings')
  assert.equal(response.status, 200)
  assert.equal(response.payload.credentialCenter, false)
  const noCenterTavily = response.payload.providers.find((provider) => provider.id === 'tavily')
  assert.equal(noCenterTavily.source, 'env')
  assert.equal(noCenterTavily.usable, true)
  process.env.TAVILY_API_KEY = 'test env with spaces'
  response = await request(noCenterServer.base, '/settings')
  const invalidTavily = response.payload.providers.find((provider) => provider.id === 'tavily')
  assert.equal(invalidTavily.configured, true)
  assert.equal(invalidTavily.usable, false)
  process.env.TAVILY_API_KEY = 'test-env-tavily-00000000'
  response = await request(noCenterServer.base, '/settings/keys/tavily', { method: 'PUT', body: { value: 'x' } })
  assert.equal(response.status, 503)
  assert.equal(response.payload.error, 'unavailable')
  response = await request(noCenterServer.base, '/settings/keys/tavily', { method: 'DELETE' })
  assert.equal(response.status, 503)
  await new Promise((resolve) => noCenterServer.server.close(resolve))

  // A credential service that cannot describe a provider must not let the page claim
  // an environment key: searches resolve through that service, not process.env.
  const brokenDescribe = makeHarness({
    credentials: {
      async describe() { throw new Error('credential metadata unavailable') },
      async set() {},
      async unset() {},
    },
    config: {},
  })
  const brokenDescribeServer = await start(brokenDescribe)
  response = await request(brokenDescribeServer.base, '/settings')
  assert.equal(response.status, 200)
  assert.equal(response.payload.credentialCenter, true)
  const brokenExa = response.payload.providers.find((provider) => provider.id === 'exa')
  assert.deepEqual(brokenExa, {
    id: 'exa', name: 'Exa', env: 'EXA_API_KEY', configured: false, source: null, masked: null, usable: false,
  }, 'a describe failure never falls back to a process-environment key')
  await new Promise((resolve) => brokenDescribeServer.server.close(resolve))

  // A tool whose name is already registered is skipped and reported as unavailable, not enabled.
  const conflict = makeHarness({
    credentials,
    config: { engines: ['exa', 'ddg'], cacheTtlSeconds: 60 },
    existing: { weather: { name: 'weather' } },
  })
  const conflictServer = await start(conflict)
  response = await request(conflictServer.base, '/settings')
  assert.equal(response.status, 200)
  assert.deepEqual(response.payload.tools.map((tool) => [tool.name, tool.enabled]), [
    ['quick_search', true],
    ['weather', false],
    ['scholar', true],
  ])
  assert.equal(response.payload.tools.find((tool) => tool.name === 'weather').reason, 'conflict')
  assert.equal(conflict.tools.has('weather'), false)
  assert.ok(conflict.warnings.some((line) => line.includes('tool "weather" is already registered')))
  await new Promise((resolve) => conflictServer.server.close(resolve))
  for (const dispose of conflict.disposers.splice(0)) dispose()
  assert.equal(conflict.providers.length, 0)
  assert.equal(conflict.routes.size, 0)

  console.log('quick search settings tests: all assertions passed')
} finally {
  if (previousExa === undefined) delete process.env.EXA_API_KEY
  else process.env.EXA_API_KEY = previousExa
  if (previousTavily === undefined) delete process.env.TAVILY_API_KEY
  else process.env.TAVILY_API_KEY = previousTavily
if (previousBrave === undefined) delete process.env.BRAVE_API_KEY
else process.env.BRAVE_API_KEY = previousBrave
if (previousBaidu === undefined) delete process.env.BAIDU_API_KEY
else process.env.BAIDU_API_KEY = previousBaidu
}
