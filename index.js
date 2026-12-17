/**
 * Quick Search, Host half.
 *
 * Registers one ctx.web search provider and keeps the built-in web_search/web_fetch
 * tools. Search tries configured keyed engines (Exa, Tavily, Brave) only when a
 * credential resolves, then falls back to keyless DuckDuckGo Lite and Bing.
 * Page fetching stays on DSH's shipped `http` provider.
 *
 * Optional tools reuse the same runtime:
 *   quick_search  time-filtered web search (recency)
 *   weather       Open-Meteo current conditions and short forecast
 *   scholar       OpenAlex citation graph (citations / references)
 */

import { createSearchProvider, createSearchRuntime } from './lib/search.js'
import { createQuickSearchTool } from './lib/tools/quick-search.js'
import { createScholarTool } from './lib/tools/scholar.js'
import { createWeatherTool } from './lib/tools/weather.js'

const TOOL_FACTORIES = [
  ['quick_search', createQuickSearchTool],
  ['weather', createWeatherTool],
  ['scholar', createScholarTool],
]

export const inject = ['web', 'tools']

/**
 * Register the search provider and the enabled small tools.
 * @param ctx - Host context exposing web and tools.
 * @param config - engines, cacheTtlSeconds, disabledTools from the bundle patch row.
 */
export function apply(ctx, config = {}) {
  const runtime = createSearchRuntime(ctx, config)
  ctx.effect(() => ctx.web.registerSearchProvider(createSearchProvider(runtime)), 'dsh-search: search provider')

  const disabled = new Set(Array.isArray(config?.disabledTools) ? config.disabledTools.map(String) : [])
  for (const [name, factory] of TOOL_FACTORIES) {
    if (disabled.has(name)) continue
    try {
      if (typeof ctx.tools.get === 'function' && ctx.tools.get(name) !== undefined) {
        ctx.logger?.warn?.(`dsh-search: tool "${name}" is already registered; skipping`)
        continue
      }
      ctx.effect(() => ctx.tools.register(factory(runtime)), `dsh-search: ${name} tool`)
    } catch (error) {
      ctx.logger?.warn?.(`dsh-search: could not register tool "${name}" (${error?.message ?? error})`)
    }
  }

}
