/** Resolve provider API keys from the DSH credential center, then the process environment. */

import { cleanWhitespace } from './text.js'

/**
 * Create a key resolver bound to the plugin context.
 * Keys already stored for the former free-search plugin remain usable because
 * both read the same credential names (for example EXA_API_KEY).
 * @param {object} ctx - Plugin context with optional `get('credentials')`.
 * @returns {(envName: string) => Promise<string>} Async resolver returning an empty string when absent.
 */
export function createKeyResolver(ctx) {
  return async function resolveKey(envName) {
    let credentials
    try {
      credentials = typeof ctx.get === 'function' ? ctx.get('credentials') : undefined
    } catch {
      credentials = undefined
    }
    if (credentials && typeof credentials.resolve === 'function') {
      try {
        const resolved = await credentials.resolve(envName)
        const value = typeof resolved?.value === 'string' ? resolved.value : ''
        if (value.trim().length > 0) return value.trim()
      } catch {
        // Fall through to the process environment.
      }
    }
    const env = process.env[envName]
    return typeof env === 'string' ? env.trim() : ''
  }
}

/** Credential/environment variable name for each keyed search engine. */
export const ENGINE_KEY_ENV = Object.freeze({
  exa: 'EXA_API_KEY',
  tavily: 'TAVILY_API_KEY',
  brave: 'BRAVE_API_KEY',
})

/**
 * Resolve a trimmed credential value or an empty string.
 * @param {object} ctx - Plugin context.
 * @param {string} envName - Credential key and environment variable name.
 * @returns {Promise<string>} API key or an empty string.
 */
export async function getApiKey(ctx, envName) {
  return cleanWhitespace(await createKeyResolver(ctx)(envName))
}
