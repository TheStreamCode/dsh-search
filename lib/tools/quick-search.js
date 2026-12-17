/** Time-filtered web search tool over the shared search runtime. */

import { RECENCY_VALUES, normalizeRecency } from '../text.js'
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
    description: 'Search the web limited to a recent time window. Use web_search for ordinary searches without a time filter.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query.' },
        recency: {
          type: 'string',
          enum: [...RECENCY_VALUES],
          description: 'Only return results from the last day, week, month, or year; engines without time-filter support ignore it.',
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
      const result = await runtime.search(query, { recency, maxResults: 10 }, exec.signal)
      return formatSearchResults(query, result, recency ? `Recent web results (${recency})` : 'Web results')
    },
  })
}
