/** Bounded HTTP JSON/HTML requests with caller cancellation and deadlines. */

const DEFAULT_TIMEOUT_MS = 15000
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024

/**
 * Read a response body up to a byte limit, canceling the stream once over budget.
 * @param {Response} response - Fetch response with a readable body.
 * @param {number} maxBytes - Maximum bytes to read.
 * @returns {Promise<string>} Decoded UTF-8 text.
 */
async function readLimited(response, maxBytes) {
  if (!response.body) return ''
  const reader = response.body.getReader()
  const chunks = []
  let size = 0
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      if (!value || value.byteLength === 0) continue
      if (size + value.byteLength > maxBytes) {
        chunks.push(value.subarray(0, Math.max(0, maxBytes - size)))
        size = maxBytes
        try { await reader.cancel() } catch { /* The stream may already be closed. */ }
        break
      }
      chunks.push(value)
      size += value.byteLength
    }
  } finally {
    try { reader.releaseLock() } catch { /* Already released. */ }
  }
  const merged = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder().decode(merged)
}

/**
 * Perform one bounded request.
 * @param {string} url - Absolute URL.
 * @param {object} [options] - method, headers, body, redirect, timeoutMs, maxBytes, signal.
 * @returns {Promise<{ok: boolean, status: number, url: string, headers: Headers, text: string}>}
 */
export async function request(url, options = {}) {
  const timeoutMs = Number.isFinite(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : DEFAULT_TIMEOUT_MS
  const maxBytes = Number.isFinite(options.maxBytes) && options.maxBytes > 0 ? options.maxBytes : DEFAULT_MAX_BYTES
  const outer = options.signal
  if (outer?.aborted) throw outer.reason ?? new Error('aborted')
  const controller = new AbortController()
  const onAbort = () => controller.abort(outer.reason)
  if (outer) outer.addEventListener('abort', onAbort, { once: true })
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort(new Error('timeout'))
  }, timeoutMs)
  try {
    const response = await fetch(url, {
      method: options.method ?? 'GET',
      headers: options.headers ?? {},
      body: options.body,
      redirect: options.redirect ?? 'follow',
      signal: controller.signal,
    })
    const text = await readLimited(response, maxBytes)
    return {
      ok: response.ok,
      status: response.status,
      url: response.url || url,
      headers: response.headers,
      text,
    }
  } catch (error) {
    if (outer?.aborted) throw outer.reason ?? error
    if (timedOut) throw new Error(`request timed out after ${timeoutMs} ms`)
    throw error instanceof Error ? error : new Error(String(error))
  } finally {
    clearTimeout(timer)
    if (outer) outer.removeEventListener('abort', onAbort)
  }
}

/**
 * Parse a JSON response body, reporting a concise error when it is malformed.
 * @param {{status: number, text: string}} response - Result of {@link request}.
 * @param {string} label - Source name for error messages.
 * @returns {any} Parsed JSON value.
 */
export function parseJson(response, label) {
  try {
    return JSON.parse(response.text)
  } catch {
    const error = new Error(`${label} returned invalid JSON (HTTP ${response.status})`)
    error.status = response.status
    throw error
  }
}

/**
 * Build an error carrying the HTTP status used by fallback cooldown decisions.
 * @param {string} label - Source name.
 * @param {number} status - HTTP status code.
 * @returns {Error} Error with a `status` property.
 */
export function httpError(label, status) {
  const error = new Error(`${label} API error (HTTP ${status})`)
  error.status = status
  return error
}
