/**
 * Settings API for the Quick Search sidebar page.
 *
 * Reads only credential metadata from the DSH credential center and writes
 * provider keys through `ctx.credentials.set` / `unset`. The submitted value
 * is never echoed, logged, or returned; responses contain only status
 * (`configured`, `source`, optional masked preview) and non-secret summary
 * values.
 */

import { ENGINE_IDS } from './engines.js'
import { ENGINE_KEY_ENV, isValidApiKey } from './keys.js'

const ROUTE_PREFIX = '/api/dsh-search'
const MAX_BODY_BYTES = 8 * 1024

export const KEY_PROVIDERS = Object.freeze([
  Object.freeze({ id: 'exa', name: 'Exa', env: ENGINE_KEY_ENV.exa }),
  Object.freeze({ id: 'tavily', name: 'Tavily', env: ENGINE_KEY_ENV.tavily }),
  Object.freeze({ id: 'brave', name: 'Brave', env: ENGINE_KEY_ENV.brave }),
  Object.freeze({ id: 'baidu', name: 'Baidu', env: ENGINE_KEY_ENV.baidu }),
])
const PROVIDER_BY_ID = new Map(KEY_PROVIDERS.map((provider) => [provider.id, provider]))

/** An expected settings failure with a stable code for HTTP mapping. */
export class SettingsError extends Error {
  /**
   * @param {string} message - User-facing explanation without secret values.
   * @param {'invalid'|'not-found'|'unavailable'|'save-failed'} [code] - Failure category.
   */
  constructor(message, code = 'invalid') {
    super(message)
    this.name = 'SettingsError'
    this.code = code
  }
}

function credentialService(ctx) {
  try {
    return typeof ctx.get === 'function' ? ctx.get('credentials') : undefined
  } catch {
    return undefined
  }
}

function fallbackPresence(envName) {
  const value = process.env[envName]
  const candidate = typeof value === 'string' ? value.trim() : ''
  return { configured: candidate.length > 0, usable: isValidApiKey(candidate) }
}

function unconfigured(provider) {
  return { ...provider, configured: false, source: null, masked: null, usable: false }
}

async function describeProvider(ctx, provider) {
  const credentials = credentialService(ctx)
  if (credentials) {
    // Key resolution treats the credential service as authoritative. The page must
    // follow the same policy: when the service is present, never fall back to the
    // process environment, which could claim a key that searches cannot resolve.
    if (typeof credentials.describe !== 'function') return unconfigured(provider)
    let info
    try {
      info = await credentials.describe(provider.env)
    } catch {
      return unconfigured(provider)
    }
    const configured = info?.configured === true
    let usable = configured
    if (configured && typeof credentials.resolve === 'function') {
      try {
        const resolved = await credentials.resolve(provider.env)
        usable = isValidApiKey(typeof resolved?.value === 'string' ? resolved.value.trim() : '')
      } catch {
        usable = false
      }
    }
    return {
      ...provider,
      configured,
      source: typeof info?.source === 'string' ? info.source : null,
      masked: typeof info?.masked === 'string' ? info.masked : null,
      usable,
    }
  }
  const { configured, usable } = fallbackPresence(provider.env)
  return { ...provider, configured, source: configured ? 'env' : null, masked: null, usable }
}

/** Credential metadata for the keyed engines. */
export async function listProviderStatus(ctx) {
  return Promise.all(KEY_PROVIDERS.map((provider) => describeProvider(ctx, provider)))
}

function validateProvider(id) {
  const provider = PROVIDER_BY_ID.get(id)
  if (provider === undefined) throw new SettingsError('Unknown API key provider.', 'not-found')
  return provider
}

function validateKey(raw) {
  if (typeof raw !== 'string') throw new SettingsError('Enter an API key first.')
  const value = raw.trim()
  if (value.length === 0) throw new SettingsError('Enter an API key first.')
  if (!isValidApiKey(value)) {
    throw new SettingsError('API keys must be printable ASCII with no spaces or control characters.')
  }
  return value
}

/**
 * Save one provider key in the DSH credential center. The stored key takes
 * precedence over an environment variable with the same name.
 * @returns {Promise<object>} Updated provider status, never the key.
 */
export async function saveProviderKey(ctx, id, rawValue) {
  const provider = validateProvider(id)
  const value = validateKey(rawValue)
  const credentials = credentialService(ctx)
  if (!credentials || typeof credentials.set !== 'function') {
    throw new SettingsError('The DSH credential center is unavailable in this profile; use environment variables instead.', 'unavailable')
  }
  try {
    await credentials.set(provider.env, value)
  } catch {
    throw new SettingsError('The API key could not be saved in the DSH credential center.', 'save-failed')
  }
  return describeProvider(ctx, provider)
}

/** Remove the stored provider key, revealing any environment fallback again. */
export async function removeProviderKey(ctx, id) {
  const provider = validateProvider(id)
  const credentials = credentialService(ctx)
  if (!credentials || typeof credentials.unset !== 'function') {
    throw new SettingsError('The DSH credential center is unavailable in this profile.', 'unavailable')
  }
  try {
    await credentials.unset(provider.env)
  } catch {
    throw new SettingsError('The saved API key could not be removed.', 'save-failed')
  }
  return describeProvider(ctx, provider)
}

function sendJson(res, status, payload, extraHeaders = {}) {
  if (res.writableEnded) return
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  })
  res.end(JSON.stringify(payload))
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0
    let tooLarge = false
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        tooLarge = true
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (tooLarge) {
        const error = new Error('body-too-large')
        error.code = 'body-too-large'
        reject(error)
        return
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null'))
      } catch (error) {
        error.code = 'invalid-json'
        reject(error)
      }
    })
    req.on('error', reject)
  })
}

/**
 * Create the authenticated prefix handler for `/api/dsh-search`.
 * @param {object} options - ctx, runtime, and enabled-tool summary.
 * @returns {(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => Promise<void>}
 */
export function createSettingsHandler({ ctx, runtime, tools }) {
  async function state() {
    return {
      ok: true,
      providers: await listProviderStatus(ctx),
      credentialCenter: Boolean(credentialService(ctx)),
      engines: runtime.engines,
      allEngines: [...ENGINE_IDS],
      tools,
      cacheTtlSeconds: runtime.cacheTtlSeconds,
    }
  }

  async function route(req, res) {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    if (!url.pathname.startsWith(ROUTE_PREFIX)) {
      sendJson(res, 404, { ok: false, error: 'not-found', message: 'Not found.' })
      return
    }
    const suffix = url.pathname.slice(ROUTE_PREFIX.length).replace(/^\/+|\/+$/g, '')
    const parts = suffix.split('/').filter(Boolean).map((part) => {
      try {
        return decodeURIComponent(part)
      } catch {
        return part
      }
    })

    if (parts.length === 1 && parts[0] === 'settings') {
      if (req.method === 'GET') {
        sendJson(res, 200, await state())
        return
      }
      sendJson(res, 405, { ok: false, error: 'method-not-allowed' }, { Allow: 'GET' })
      return
    }

    if (parts.length === 3 && parts[0] === 'settings' && parts[1] === 'keys' && parts[2]) {
      const id = parts[2]
      if (req.method === 'PUT') {
        let body
        try {
          body = await readJsonBody(req)
        } catch (error) {
          if (error?.code === 'body-too-large') {
            sendJson(res, 413, { ok: false, error: 'body-too-large', message: 'The request is too large.' })
          } else {
            sendJson(res, 400, { ok: false, error: 'invalid-json', message: 'The request body must be JSON.' })
          }
          return
        }
        const provider = await saveProviderKey(ctx, id, body?.value)
        if (typeof runtime.invalidate === 'function') runtime.invalidate()
        sendJson(res, 200, { ok: true, provider })
        return
      }
      if (req.method === 'DELETE') {
        const provider = await removeProviderKey(ctx, id)
        if (typeof runtime.invalidate === 'function') runtime.invalidate()
        sendJson(res, 200, { ok: true, provider })
        return
      }
      sendJson(res, 405, { ok: false, error: 'method-not-allowed' }, { Allow: 'PUT, DELETE' })
      return
    }

    sendJson(res, 404, { ok: false, error: 'not-found', message: 'Not found.' })
  }

  return async function handleSettingsRequest(req, res, peer) {
    if (peer?.principal?.kind !== 'owner') {
      sendJson(res, 403, {
        ok: false,
        error: 'owner-only',
        message: 'Quick Search settings are available only to the owner of this DSH Host.',
      })
      return
    }
    try {
      await route(req, res)
    } catch (error) {
      if (res.writableEnded) return
      if (error instanceof SettingsError) {
        const status = error.code === 'not-found' ? 404 : error.code === 'unavailable' ? 503 : error.code === 'save-failed' ? 500 : 400
        sendJson(res, status, { ok: false, error: error.code, message: error.message })
        return
      }
      ctx.logger?.warn?.(`dsh-search: settings request failed (${typeof error?.code === 'string' ? error.code : 'error'})`)
      sendJson(res, 500, { ok: false, error: 'settings-error', message: 'The settings request failed. Try again.' })
    }
  }
}
