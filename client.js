window.__ModuleLoader__.load({
  id: '@thestreamcode/dsh-search',
  factory(require) {
    const React = require('react')
    const { useCallback, useEffect, useRef, useState } = React
    const h = React.createElement

    const API_BASE = 'api/dsh-search'

    const PROVIDER_COPY = {
      exa: 'Semantic search. Tried first when a key is configured.',
      tavily: 'Agent-oriented search. Tried after Exa.',
      brave: 'Independent web index. Tried after Tavily.',
      baidu: 'Baidu Qianfan web search, useful for Chinese-language results. Tried after Brave.',
    }

    const ENGINE_NAMES = {
      exa: 'Exa',
      tavily: 'Tavily',
      brave: 'Brave',
      baidu: 'Baidu',
      ddg: 'DuckDuckGo',
      bing: 'Bing',
    }

    const TOOL_COPY = {
      quick_search: 'Search the web within a recent time window: the last day, week, month or year.',
      weather: 'Current conditions and a short daily forecast for a place name, from Open-Meteo.',
      scholar: 'Papers that cite a work, or the works it references, from OpenAlex.',
    }

    function apiUrl(endpoint) {
      try {
        return new URL(`${API_BASE}/${endpoint}`, document.baseURI).toString()
      } catch {
        return `/${API_BASE}/${endpoint}`
      }
    }

    async function apiRequest(endpoint, options = {}) {
      const headers = { Accept: 'application/json', ...(options.headers ?? {}) }
      if (options.body !== undefined) headers['Content-Type'] = 'application/json'
      let response
      try {
        response = await fetch(apiUrl(endpoint), { ...options, headers })
      } catch {
        throw new Error('Could not reach the Quick Search service. Check that the plugin is enabled and try again.')
      }
      let payload = null
      try {
        payload = await response.json()
      } catch {
        // Keep the status-based message below when the body is not JSON.
      }
      if (!response.ok || !payload || payload.ok !== true) {
        throw new Error(payload?.message || `The request failed (HTTP ${response.status}).`)
      }
      return payload
    }

    const CSS = `
.qs-page {
  --qs-serif: Georgia, 'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', serif;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
  font-family: inherit;
  font-size: 14px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
.qs-page * { box-sizing: border-box; }
.qs-scroll { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; }
.qs-column { width: 100%; max-width: 840px; margin: 0 auto; padding: 42px 32px 88px; }
.qs-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  padding-bottom: 20px;
  margin-bottom: 24px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.qs-title {
  margin: 0 0 7px;
  font-family: var(--qs-serif);
  font-size: 32px;
  font-weight: 500;
  line-height: 1.08;
  letter-spacing: -0.015em;
}
.qs-lede { margin: 0; max-width: 560px; color: var(--dsw-alias-label-secondary); font-size: 13.5px; line-height: 1.55; }
.qs-page button { font-family: inherit; }
.qs-primary, .qs-secondary, .qs-link-button, .qs-refresh, .qs-input {
  font-family: inherit;
  color: var(--dsw-alias-label-primary);
}
.qs-refresh {
  flex: none;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  padding: 6px 12px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 12.5px;
  line-height: 1.3;
  cursor: pointer;
  transition: background-color .15s ease, color .15s ease;
}
.qs-refresh:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.qs-refresh:disabled { opacity: .45; cursor: default; }
.qs-primary {
  flex: none;
  border: none;
  border-radius: 999px;
  padding: 7px 14px;
  background: var(--dsw-alias-button-info-fill);
  color: var(--dsw-alias-label-on-color);
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.3;
  cursor: pointer;
  transition: background-color .15s ease;
}
.qs-primary:hover:not(:disabled) { background: var(--dsw-alias-button-info-hover); }
.qs-primary:disabled { opacity: .45; cursor: default; }
.qs-secondary {
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 999px;
  padding: 5px 11px;
  background: transparent;
  font-size: 12.5px;
  line-height: 1.3;
  cursor: pointer;
}
.qs-secondary:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
.qs-secondary:disabled { opacity: .45; cursor: default; }
.qs-link-button {
  border: none;
  border-radius: 7px;
  padding: 5px 8px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 1.3;
  cursor: pointer;
  transition: color .15s ease, background-color .15s ease;
}
.qs-link-button:hover:not(:disabled) { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-interactive-bg-hover); }
.qs-link-button:disabled { opacity: .45; cursor: default; }
.qs-danger-text { color: var(--dsw-alias-state-error-primary); }
.qs-page button:focus-visible, .qs-page input:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.qs-notice {
  margin: -6px 0 20px;
  padding: 8px 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-size: 12.5px;
  line-height: 1.5;
}
.qs-notice:empty {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  border: 0;
  white-space: nowrap;
}
.qs-section { margin-bottom: 34px; }
.qs-section-title { margin: 0 0 4px; font-family: var(--qs-serif); font-size: 20px; font-weight: 500; line-height: 1.25; letter-spacing: -0.005em; }
.qs-section-note { margin: 0 0 12px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.5; }
.qs-order { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--dsw-alias-border-l1); }
.qs-order li { display: flex; align-items: baseline; gap: 10px; padding: 9px 0; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.qs-order-num { flex: none; width: 16px; color: var(--dsw-alias-label-secondary); font-size: 12px; font-variant-numeric: tabular-nums; }
.qs-order-name { flex: none; font-size: 13.5px; font-weight: 600; }
.qs-order-detail { margin-left: auto; color: var(--dsw-alias-label-secondary); font-size: 12px; text-align: right; }
.qs-key { padding: 16px 0 18px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.qs-key-head { display: flex; align-items: baseline; flex-wrap: wrap; gap: 8px 10px; }
.qs-key-name { margin: 0; font-size: 14.5px; font-weight: 600; line-height: 1.3; }
.qs-status { border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; padding: 2px 9px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 1.4; white-space: nowrap; }
.qs-status-on { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-state-business-primary); }
.qs-key-desc { margin: 5px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.5; }
.qs-key-meta { margin: 5px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.5; }
.qs-key-env { font-family: ui-monospace, 'Cascadia Code', Consolas, monospace; font-size: 11.5px; color: var(--dsw-alias-label-primary); }
.qs-key-form { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 11px; }
.qs-input {
  flex: 1 1 260px;
  min-width: 0;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 9px;
  padding: 8px 11px;
  background: var(--dsw-alias-bg-layer-1);
  font-size: 13px;
  line-height: 1.4;
}
.qs-input::placeholder { color: var(--dsw-alias-label-secondary); }
.qs-input:disabled { opacity: .55; }
.qs-inline-error { margin: 8px 0 0; color: var(--dsw-alias-state-error-primary); font-size: 12.5px; line-height: 1.5; }
.qs-confirm { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 9px; }
.qs-confirm-text { color: var(--dsw-alias-label-secondary); font-size: 12.5px; }
.qs-tools { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
.qs-tool { padding-top: 10px; border-top: 1px solid var(--dsw-alias-border-l1); }
.qs-tool-head { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px 8px; }
.qs-tool-name { font-family: ui-monospace, 'Cascadia Code', Consolas, monospace; font-size: 12.5px; font-weight: 600; }
.qs-tool-state { color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
.qs-tool-desc { margin: 5px 0 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.5; }
.qs-note { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; line-height: 1.55; }
.qs-text { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 13.5px; line-height: 1.55; }
.qs-loading { padding: 56px 24px; text-align: center; color: var(--dsw-alias-label-secondary); font-size: 14px; }
.qs-load-error { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; padding: 12px 16px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); }
.qs-load-error p { margin: 0; color: var(--dsw-alias-label-primary); font-size: 13.5px; }
@media (max-width: 640px) {
  .qs-column { padding: 28px 20px 64px; }
  .qs-header { flex-wrap: wrap; row-gap: 10px; }
  .qs-title { font-size: 28px; }
  .qs-tools { grid-template-columns: 1fr; }
}
@media (pointer: coarse) {
  .qs-primary, .qs-secondary, .qs-refresh { min-height: 38px; }
  .qs-input { min-height: 40px; font-size: 16px; }
}
@media (prefers-reduced-motion: reduce) {
  .qs-page * { transition: none !important; animation: none !important; }
}
`

    function SearchIcon({ size }) {
      const edge = typeof size === 'number' ? size : 18
      return h('svg', {
        width: edge,
        height: edge,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
      },
        h('circle', { cx: 10.5, cy: 10.5, r: 6.75 }),
        h('path', { d: 'M15.6 15.6 21 21' }),
        h('path', { d: 'M10.5 7.3c.26 1.47 1.03 2.24 2.5 2.5-1.47.26-2.24 1.03-2.5 2.5-.26-1.47-1.03-2.24-2.5-2.5 1.47-.26 2.24-1.03 2.5-2.5Z' }),
      )
    }

    function KeyCard({ provider, credentialCenter, onUpdated }) {
      const [value, setValue] = useState('')
      const [pending, setPending] = useState(null)
      const [error, setError] = useState('')
      const [confirming, setConfirming] = useState(false)
      const inputRef = useRef(null)
      const removeRef = useRef(null)
      const confirmRef = useRef(null)
      useEffect(() => {
        if (confirming) {
          try { confirmRef.current?.focus() } catch { /* The key was removed. */ }
        }
      }, [confirming])
      const stored = provider.source === 'file'
      const configured = provider.configured === true
      const usable = configured && provider.usable !== false
      const invalid = configured && provider.usable === false
      const source = typeof provider.source === 'string' ? provider.source : ''
      const sourceLabel = source === 'env'
        ? 'From environment'
        : source === 'project-env'
          ? 'From project environment'
          : source === 'user-env'
            ? 'From user environment'
            : 'Configured'
      const statusText = !configured
        ? 'Not set'
        : invalid
          ? 'Invalid key'
          : stored
            ? (provider.masked ? `Saved ${provider.masked}` : 'Saved')
            : sourceLabel
      const note = stored
        ? 'Stored in the DSH credential center. Saving a new key replaces it.'
        : invalid
          ? `The configured ${provider.env} value cannot be sent as an API key. Save a valid printable ASCII key to replace it.`
          : configured
            ? `${provider.env} is set outside the DSH credential center. A key saved here overrides it.`
            : `Searches skip ${provider.name} until a key is saved or ${provider.env} is set.`
      const saving = pending !== null

      const save = useCallback(async (event) => {
        event.preventDefault()
        if (saving) return
        if (value.trim().length === 0) {
          setError('Enter an API key first.')
          return
        }
        setPending('save')
        setError('')
        try {
          const payload = await apiRequest(`settings/keys/${provider.id}`, {
            method: 'PUT',
            body: JSON.stringify({ value }),
          })
          setValue('')
          setConfirming(false)
          onUpdated(payload.provider, `${provider.name} key saved. The next search will use it.`)
        } catch (requestError) {
          setError(requestError?.message || 'The key could not be saved. Try again.')
        } finally {
          setPending(null)
        }
      }, [onUpdated, provider.id, provider.name, saving, value])

      const remove = useCallback(async () => {
        if (saving) return
        setPending('remove')
        setError('')
        try {
          const payload = await apiRequest(`settings/keys/${provider.id}`, { method: 'DELETE' })
          setConfirming(false)
          onUpdated(payload.provider, `Saved ${provider.name} key removed.`)
          window.requestAnimationFrame(() => {
            try { inputRef.current?.focus() } catch { /* The page may have unmounted. */ }
          })
        } catch (requestError) {
          setError(requestError?.message || 'The key could not be removed. Try again.')
        } finally {
          setPending(null)
        }
      }, [onUpdated, provider.id, provider.name, saving])

      const storedNow = provider.source === 'file'
      return h('article', { className: 'qs-key', 'aria-labelledby': `qs-key-title-${provider.id}` },
        h('div', { className: 'qs-key-head' },
          h('h3', { id: `qs-key-title-${provider.id}`, className: 'qs-key-name' }, provider.name),
          h('span', { className: `qs-status${usable ? ' qs-status-on' : ''}` }, statusText),
        ),
        h('p', { className: 'qs-key-desc' }, PROVIDER_COPY[provider.id] || 'Search provider API key.'),
        h('p', { className: 'qs-key-meta' }, note),
        h('form', { className: 'qs-key-form', onSubmit: save },
          h('input', {
            ref: inputRef,
            className: 'qs-input',
            type: 'password',
            value,
            onChange: (event) => {
              setValue(event.target.value)
              if (error) setError('')
            },
            placeholder: provider.configured
              ? `Enter a new ${provider.name} key to replace it`
              : `Paste your ${provider.name} API key`,
            'aria-label': `New ${provider.name} API key`,
            'aria-invalid': error ? true : undefined,
            'aria-describedby': error ? `qs-key-error-${provider.id}` : undefined,
            autoComplete: 'off',
            spellCheck: false,
            disabled: saving || !credentialCenter,
          }),
          h('button', {
            type: 'submit',
            className: 'qs-primary',
            disabled: saving || !credentialCenter || value.trim().length === 0,
          }, pending === 'save' ? 'Saving…' : 'Save key'),
          storedNow
            ? h('button', {
                ref: removeRef,
                type: 'button',
                className: 'qs-link-button qs-danger-text',
                'aria-expanded': confirming,
                onClick: () => setConfirming(true),
                disabled: saving || confirming,
              }, 'Remove saved key')
            : null,
        ),
        confirming
          ? h('div', { className: 'qs-confirm', role: 'group', 'aria-label': `Remove saved ${provider.name} key` },
              h('span', { className: 'qs-confirm-text' }, `Remove the saved ${provider.name} key?`),
              h('button', {
                ref: confirmRef,
                type: 'button',
                className: 'qs-secondary qs-danger-text',
                onClick: remove,
                disabled: saving,
              }, pending === 'remove' ? 'Removing…' : 'Remove'),
              h('button', {
                type: 'button',
                className: 'qs-link-button',
                onClick: () => {
                  setConfirming(false)
                  window.requestAnimationFrame(() => {
                    try { removeRef.current?.focus() } catch { /* The key was removed. */ }
                  })
                },
                disabled: saving,
              }, 'Cancel'),
            )
          : null,
        error ? h('p', { id: `qs-key-error-${provider.id}`, className: 'qs-inline-error', role: 'alert' }, error) : null,
      )
    }

    function QuickSearchPage() {
      const [state, setState] = useState(null)
      const [loading, setLoading] = useState(true)
      const [loadError, setLoadError] = useState('')
      const [notice, setNotice] = useState('')
      const aliveRef = useRef(true)
      const loadGenerationRef = useRef(0)

      useEffect(() => {
        aliveRef.current = true
        return () => { aliveRef.current = false }
      }, [])

      const load = useCallback(async () => {
        const generation = ++loadGenerationRef.current
        setLoading(true)
        setLoadError('')
        try {
          const payload = await apiRequest('settings')
          if (!aliveRef.current || generation !== loadGenerationRef.current) return
          setState(payload)
        } catch (error) {
          if (aliveRef.current && generation === loadGenerationRef.current) {
            setLoadError(error?.message || 'The Quick Search settings could not load.')
          }
        } finally {
          if (aliveRef.current && generation === loadGenerationRef.current) setLoading(false)
        }
      }, [])

      useEffect(() => { void load() }, [load])

      useEffect(() => {
        if (!notice) return undefined
        const timer = setTimeout(() => setNotice(''), 6000)
        return () => clearTimeout(timer)
      }, [notice])

      const onUpdated = useCallback((provider, message) => {
        loadGenerationRef.current += 1
        setLoading(false)
        setLoadError('')
        setState((current) => current === null
          ? current
          : {
              ...current,
              providers: current.providers.map((item) => (item.id === provider.id ? provider : item)),
            })
        setNotice(message)
      }, [])

      const providerById = new Map((state?.providers ?? []).map((provider) => [provider.id, provider]))
      const engines = Array.isArray(state?.engines) ? state.engines : []
      const cacheSeconds = state?.cacheTtlSeconds
      const cacheText = cacheSeconds > 0
        ? cacheSeconds % 60 === 0
          ? `${cacheSeconds / 60} minute${cacheSeconds === 60 ? '' : 's'}`
          : `${cacheSeconds} seconds`
        : 'disabled'

      let content
      if (loading && state === null) {
        content = h('div', { className: 'qs-loading', role: 'status' }, 'Loading Quick Search settings…')
      } else if (loadError && state === null) {
        content = h('div', { className: 'qs-load-error', role: 'alert' },
          h('p', null, loadError),
          h('button', { type: 'button', className: 'qs-secondary', onClick: () => { void load() } }, 'Retry'),
        )
      } else if (state !== null) {
        content = [
          loadError ? h('p', { key: 'load-error', className: 'qs-inline-error', role: 'alert' }, loadError) : null,
          h('section', { key: 'order', className: 'qs-section', 'aria-labelledby': 'qs-order-title' },
            h('h2', { id: 'qs-order-title', className: 'qs-section-title' }, 'Search order'),
            h('p', { className: 'qs-section-note' },
              'Engines are tried in this order. A keyed engine without a key is skipped. The first engine that returns results wins.'),
            h('ol', { className: 'qs-order' },
              engines.map((id, index) => {
                const provider = providerById.get(id)
                const keyed = provider !== undefined
                return h('li', { key: id },
                  h('span', { className: 'qs-order-num', 'aria-hidden': true }, String(index + 1)),
                  h('span', { className: 'qs-order-name' }, ENGINE_NAMES[id] || id),
                  h('span', { className: 'qs-order-detail' },
                    keyed ? (provider.configured === true && provider.usable !== false ? 'Key ready' : 'Needs a key') : 'No key needed'),
                )
              }),
            ),
          ),
          h('section', { key: 'keys', className: 'qs-section', 'aria-labelledby': 'qs-keys-title' },
            h('h2', { id: 'qs-keys-title', className: 'qs-section-title' }, 'API keys'),
            h('p', { className: 'qs-section-note' },
              state.credentialCenter
                ? 'Keys are held by the DSH credential center, never in plugin configuration or browser storage. The masked preview is read back from the credential center; the key itself is never returned to this page.'
                : 'The DSH credential center is unavailable in this profile. Keys can only come from environment variables.'),
            state.providers.map((provider) => h(KeyCard, {
              key: provider.id,
              provider,
              credentialCenter: state.credentialCenter,
              onUpdated,
            })),
          ),
          h('section', { key: 'tools', className: 'qs-section', 'aria-labelledby': 'qs-tools-title' },
            h('h2', { id: 'qs-tools-title', className: 'qs-section-title' }, 'Optional tools'),
            h('p', { className: 'qs-section-note' }, 'These tools reuse the same search runtime and do not need separate credentials.'),
            h('ul', { className: 'qs-tools' },
              (state.tools ?? []).map((tool) => h('li', { key: tool.name, className: 'qs-tool' },
                h('div', { className: 'qs-tool-head' },
                  h('code', { className: 'qs-tool-name' }, tool.name),
                  h('span', { className: 'qs-tool-state' }, tool.enabled
                    ? 'Enabled'
                    : tool.reason === 'conflict'
                      ? 'Skipped: name already registered'
                      : tool.reason === 'registration-failed'
                        ? 'Skipped: registration failed'
                        : 'Disabled in configuration'),
                ),
                h('p', { className: 'qs-tool-desc' }, TOOL_COPY[tool.name] || ''),
              )),
            ),
          ),
          h('p', { key: 'note', className: 'qs-note' },
            `In DSH's Web search settings choose Quick Search as the provider (web.searchProvider: quick-search) and keep the http fetch provider. The in-memory result cache is ${cacheText}.`),
        ]
      } else {
        content = null
      }

      return h('section', { className: 'qs-page', 'aria-label': 'Quick Search' },
        h('style', null, CSS),
        h('div', { className: 'qs-scroll' },
          h('div', { className: 'qs-column' },
            h('header', { className: 'qs-header' },
              h('div', null,
                h('h1', { className: 'qs-title' }, 'Quick Search'),
                h('p', { className: 'qs-lede' }, 'Free-first web search for DeepSeek Harness. Add a provider key to try Exa, Tavily, Brave or Baidu first; without keys, searches fall back to DuckDuckGo and Bing.'),
              ),
              h('button', {
                type: 'button',
                className: 'qs-refresh',
                onClick: () => { void load() },
                disabled: loading,
              }, loading ? 'Loading…' : 'Refresh'),
            ),
            h('p', { className: 'qs-notice', role: 'status', 'aria-live': 'polite' }, notice),
            content,
          ),
        ),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: 'search',
          order: 27,
          label: () => 'Quick Search',
        }, SearchIcon))
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: 'search',
        }, QuickSearchPage))
      },
    }
  },
})
