/** Resolve provider API keys from the DSH credential center, then the process environment. */

const API_KEY_PATTERN = /^[\x21-\x7E]+$/
const MAX_API_KEY_LENGTH = 4096

/**
 * Whether a trimmed value can be sent in an HTTP authorization header.
 * API keys are printable non-space ASCII; anything else is skipped or refused
 * before it can reach a provider request.
 * @param {unknown} value - Candidate key.
 * @returns {boolean} True for a usable key.
 */
export function isValidApiKey(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_API_KEY_LENGTH && API_KEY_PATTERN.test(value)
}

function usableResolvedKey(value) {
  if (typeof value !== 'string') return ''
  const candidate = value.trim()
  return isValidApiKey(candidate) ? candidate : ''
}

/**
 * Create a key resolver bound to the plugin context.
 * Keys already stored for the former free-search plugin remain usable because
 * both read the same credential names (for example EXA_API_KEY).
 * When the credentials service is present it is authoritative, including its
 * launch-time environment snapshot and `.env` layers. Reading `process.env`
 * directly is only the fallback for profiles without that service.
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
        return typeof resolved?.value === 'string' ? usableResolvedKey(resolved.value) : ''
      } catch {
        return ''
      }
    }
    const env = process.env[envName]
    return usableResolvedKey(env)
  }
}

/** Credential/environment variable name for each keyed search engine. */
export const ENGINE_KEY_ENV = Object.freeze({
  exa: 'EXA_API_KEY',
  tavily: 'TAVILY_API_KEY',
  brave: 'BRAVE_API_KEY',
  baidu: 'BAIDU_API_KEY',
})

/**
 * Resolve a trimmed credential value or an empty string.
 * @param {object} ctx - Plugin context.
 * @param {string} envName - Credential key and environment variable name.
 * @returns {Promise<string>} API key or an empty string.
 */
export async function getApiKey(ctx, envName) {
  return createKeyResolver(ctx)(envName)
}
