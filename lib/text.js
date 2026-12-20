/** Small, dependency-free text and HTML helpers shared by search adapters and tools. */

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—',
  hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', middot: '·', bull: '•',
  copy: '©', reg: '®', trade: '™', laquo: '«', raquo: '»', deg: '°',
}

/**
 * Decode common named and numeric HTML entities.
 * @param {unknown} input - Raw text.
 * @returns {string} Decoded text.
 */
export function decodeEntities(input) {
  return String(input ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);/gi, (match, body) => {
    if (body[0] === '#') {
      const hex = body[1] === 'x' || body[1] === 'X'
      const code = hex ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10)
      if (Number.isFinite(code) && code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)) {
        try { return String.fromCodePoint(code) } catch { return match }
      }
      return match
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? match
  })
}

/**
 * Collapse runs of whitespace into single spaces and trim.
 * @param {unknown} input - Raw text.
 * @returns {string} Cleaned single-line text.
 */
export function cleanWhitespace(input) {
  return String(input ?? '').replace(/\s+/g, ' ').trim()
}

/**
 * Remove tags from an HTML fragment, decode entities, and collapse whitespace.
 * @param {unknown} html - HTML fragment such as a search-result title or snippet.
 * @returns {string} Plain text.
 */
export function stripHtml(html) {
  return cleanWhitespace(decodeEntities(String(html ?? '').replace(/<[^>]*>/g, ' ')))
}

/**
 * Convert a full HTML document into compact readable text.
 * @param {unknown} html - HTML document.
 * @returns {string} Plain text with paragraph-ish breaks collapsed to spaces.
 */
export function htmlToText(html) {
  const withoutHidden = String(html ?? '')
    .replace(/<(script|style|noscript|svg|template|head)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
  return cleanWhitespace(decodeEntities(withoutHidden.replace(/<[^>]*>/g, ' ')))
}

/**
 * Truncate text with an ellipsis marker.
 * @param {unknown} input - Text to truncate.
 * @param {number} max - Maximum output length including the ellipsis.
 * @returns {string} Bounded text.
 */
export function truncate(input, max) {
  const text = String(input ?? '')
  if (max <= 0) return ''
  if (text.length <= max) return text
  let limit = max - 1
  const last = text.charCodeAt(limit - 1)
  if (last >= 0xd800 && last <= 0xdbff) limit -= 1
  return `${text.slice(0, limit).trimEnd()}…`
}

/**
 * Ensure text is valid UTF-8 encodable (no lone surrogates) for lossless tool values.
 * @param {unknown} input - Text to normalize.
 * @returns {string} Well-formed text.
 */
export function wellFormed(input) {
  const text = String(input ?? '')
  return typeof text.toWellFormed === 'function' ? text.toWellFormed() : text
}

/**
 * Clamp an integer setting, falling back to a default when invalid.
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Default value.
 * @param {number} min - Inclusive minimum.
 * @param {number} max - Inclusive maximum.
 * @returns {number} Validated integer.
 */
export function clampInt(value, fallback, min, max) {
  if (value === null || value === undefined) return fallback
  if (typeof value !== 'number' && typeof value !== 'string') return fallback
  if (typeof value === 'string' && value.trim() === '') return fallback
  const number = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, Math.round(number)))
}

/** Supported recency windows for time-filtered searches. */
export const RECENCY_VALUES = Object.freeze(['day', 'week', 'month', 'year'])

/**
 * Validate an optional recency value.
 * @param {unknown} value - Candidate recency string.
 * @returns {'day'|'week'|'month'|'year'|undefined} Valid recency, or undefined when absent.
 */
export function normalizeRecency(value) {
  if (value === undefined || value === null) return undefined
  const text = String(value).trim().toLowerCase()
  if (text === '') return undefined
  if (RECENCY_VALUES.includes(text)) return text
  throw new Error(`recency must be one of: ${RECENCY_VALUES.join(', ')}`)
}

/**
 * Return a short error message without stack traces.
 * @param {unknown} error - Thrown value.
 * @returns {string} Bounded message.
 */
export function shortError(error) {
  const message = error instanceof Error ? error.message : String(error ?? 'unknown error')
  return truncate(cleanWhitespace(message), 180)
}
