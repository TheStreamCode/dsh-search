/** Time-filtered web search tool over the shared search runtime. */

import { RECENCY_VALUES, clampInt, normalizeRecency } from '../text.js'
import { textTool } from './define.js'
import { formatSearchResults } from './format.js'

/**
 * Create the quick_search tool.
 * @param {{search: Function}} runtime - Shared search runtime.
 * @returns {object} Raw ToolDefinition.
 */
export function createQuickSearchTool(runtime) {
  return textTool({
    name: 'quick_search',
    description: 'Search the web limited to a recent time window. Use web_search for ordinary searches without a time filter. Returns a compact list of sources.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query.' },
        recency: {
          type: 'string',
          enum: [...RECENCY_VALUES],
          description: 'Only return results from the last day, week, month, or year; engines without time-filter support ignore it.',
        },
        maxResults: {
          type: 'integer',
          minimum: 1,
          maximum: 10,
          description: 'Maximum number of sources to return (default 5).',
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
    host: 'independent',
    timeoutMs: 40000,
    async run(args, exec) {
      const query = typeof args.query === 'string' ? args.query.trim() : ''
      if (!query) throw new Error('quick_search: query is required')
      const recency = normalizeRecency(args.recency)
      const maxResults = clampInt(args.maxResults, 5, 1, 10)
      const result = await runtime.search(query, { recency, maxResults }, exec.signal)
      return formatSearchResults(query, result, recency ? `Recent web results (${recency})` : 'Web results')
    },
  })
}
