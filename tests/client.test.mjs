import assert from 'node:assert/strict'

let captured = null
globalThis.window = { __ModuleLoader__: { load(spec) { captured = spec } } }
await import('../client.js')

assert.equal(captured.id, '@thestreamcode/dsh-search')

let override = null
let hookIndex = 0

const React = {
  createElement(type, props, ...children) {
    if (typeof type === 'function') {
      const savedOverride = override
      const savedIndex = hookIndex
      override = null
      hookIndex = 0
      const rendered = type({ ...(props ?? {}), children })
      override = savedOverride
      hookIndex = savedIndex
      return rendered
    }
    return { type, props: props ?? {}, children }
  },
  useState(initial) {
    const index = hookIndex++
    if (override !== null && index < override.length && override[index] !== undefined) return [override[index], () => {}]
    return [typeof initial === 'function' ? initial() : initial, () => {}]
  },
  useEffect() {},
  useRef(initial) { return { current: initial } },
  useCallback(fn) { return fn },
}

const plugin = captured.factory((name) => {
  assert.equal(name, 'react')
  return React
})
assert.deepEqual(plugin.inject, ['slots'])

const registered = []
plugin.apply({
  slots: {
    inject(slotName, callback) { callback() },
    register(options, component) {
      registered.push({ options, component })
      return () => {}
    },
  },
})
assert.equal(registered.length, 2)
assert.equal(registered[0].options.name, 'sidebar.panellist')
assert.equal(registered[0].options.id, 'search')
assert.equal(registered[0].options.order, 27)
assert.equal(registered[0].options.label(), 'Quick Search')
assert.equal(registered[1].options.name, 'main')
assert.equal(registered[1].options.key, 'search')

const icon = registered[0].component({ size: 18 })
assert.equal(icon.type, 'svg')
assert.equal(icon.props.width, 18)
assert.equal(icon.props['aria-hidden'], true)

const payload = {
  ok: true,
  credentialCenter: true,
  providers: [
    { id: 'exa', name: 'Exa', env: 'EXA_API_KEY', configured: true, source: 'file', masked: '••••cdef', usable: true },
    { id: 'tavily', name: 'Tavily', env: 'TAVILY_API_KEY', configured: true, source: 'env', masked: null, usable: true },
    { id: 'brave', name: 'Brave', env: 'BRAVE_API_KEY', configured: false, source: null, masked: null, usable: false },
    { id: 'baidu', name: 'Baidu', env: 'BAIDU_API_KEY', configured: false, source: null, masked: null, usable: false },
  ],
  engines: ['exa', 'tavily', 'brave', 'baidu', 'ddg', 'bing'],
  allEngines: ['exa', 'tavily', 'brave', 'baidu', 'ddg', 'bing'],
  tools: [
    { name: 'quick_search', enabled: true },
    { name: 'weather', enabled: false },
    { name: 'scholar', enabled: true },
  ],
  cacheTtlSeconds: 300,
}

function render(values) {
  override = values
  hookIndex = 0
  const tree = registered[1].component({})
  override = null
  hookIndex = 0
  return JSON.stringify(tree)
}

const loading = render([])
assert.match(loading, /Quick Search/)
assert.match(loading, /Loading Quick Search settings/)
assert.match(loading, /"aria-label":"Quick Search"/)

const failed = render([null, false, 'The settings could not load.'])
assert.match(failed, /The settings could not load\./)
assert.match(failed, /"role":"alert"/)
assert.match(failed, /Retry/)

const loaded = render([payload, false, '', ''])
assert.match(loaded, /Free-first web search for DeepSeek Harness\./)
assert.match(loaded, /"Search order"/)
assert.match(loaded, /Key ready/)
assert.match(loaded, /Needs a key/)
assert.match(loaded, /No key needed/)
assert.match(loaded, /"API keys"/)
assert.match(loaded, /Saved ••••cdef/)
assert.match(loaded, /From environment/)
assert.match(loaded, /Not set/)
assert.match(loaded, /Remove saved key/)
assert.equal(loaded.split('Remove saved key').length - 1, 1, 'only a stored key can be removed')
assert.match(loaded, /New Exa API key/)
assert.match(loaded, /New Tavily API key/)
assert.match(loaded, /New Baidu API key/)
assert.match(loaded, /Save key/)
assert.match(loaded, /"Optional tools"/)
assert.match(loaded, /Disabled in configuration/)
assert.match(loaded, /weather/)
assert.match(loaded, /quick_search/)
assert.match(loaded, /cache is 5 minutes/)
assert.match(loaded, /web\.searchProvider: quick-search/)
assert.match(loaded, /"aria-label":"New Exa API key"/)
assert.match(loaded, /"aria-label":"New Brave API key"/)
assert.match(loaded, /"aria-label":"New Baidu API key"/)

const noCenter = render([{ ...payload, credentialCenter: false }, false, '', ''])
assert.match(noCenter, /credential center is unavailable in this profile/i)
assert.match(noCenter, /From environment/)
assert.match(noCenter, /New Exa API key/)

const noticed = render([payload, false, '', 'Brave key saved.'])
assert.match(noticed, /Brave key saved\./)
assert.match(noticed, /"role":"status"/)

const invalid = render([{
  ...payload,
  providers: [
    { ...payload.providers[0], source: 'env', masked: null, usable: false },
    payload.providers[1],
    payload.providers[2],
  ],
}, false, '', ''])
assert.match(invalid, /Invalid key/)
assert.match(invalid, /cannot be sent as an API key/)

const fromDotenv = render([{
  ...payload,
  providers: [
    payload.providers[0],
    payload.providers[1],
    { ...payload.providers[2], configured: true, source: 'project-env', usable: true },
  ],
}, false, '', ''])
assert.match(fromDotenv, /From project environment/)

const skippedTools = render([{
  ...payload,
  tools: [
    { name: 'quick_search', enabled: true },
    { name: 'weather', enabled: false, reason: 'conflict' },
    { name: 'scholar', enabled: false, reason: 'registration-failed' },
  ],
}, false, '', ''])
assert.match(skippedTools, /Skipped: name already registered/)
assert.match(skippedTools, /Skipped: registration failed/)

console.log('quick search client smoke test: all assertions passed')
