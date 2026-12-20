/**
 * Quick Search, Host half.
 *
 * Registers one ctx.web search provider and keeps the built-in web_search/web_fetch
 * tools. Search tries configured keyed engines (Exa, Tavily, Brave, Baidu) only when a
 * credential resolves, then falls back to keyless DuckDuckGo Lite and Bing.
 * Page fetching stays on DSH's shipped `http` provider.
 *
 * Optional tools reuse the same runtime:
 *   quick_search  time-filtered web search (recency)
 *   weather       Open-Meteo current conditions and short forecast
 *   scholar       OpenAlex citation graph (citations / references)
 */

import { createSearchProvider, createSearchRuntime } from './lib/search.js'
import { createSettingsHandler } from './lib/settings.js'
import { createQuickSearchTool } from './lib/tools/quick-search.js'
import { createScholarTool } from './lib/tools/scholar.js'
import { createWeatherTool } from './lib/tools/weather.js'

const TOOL_FACTORIES = [
  ['quick_search', createQuickSearchTool],
  ['weather', createWeatherTool],
  ['scholar', createScholarTool],
]

export const inject = ['web', 'tools', 'webServer']

/**
 * Register the search provider and the enabled small tools.
 * @param ctx - Host context exposing web and tools.
 * @param config - engines, cacheTtlSeconds, disabledTools from the bundle patch row.
 */
export function apply(ctx, config = {}) {
  const runtime = createSearchRuntime(ctx, config)
  ctx.effect(() => ctx.web.registerSearchProvider(createSearchProvider(runtime)), 'dsh-search: search provider')

  const disabled = new Set(Array.isArray(config?.disabledTools) ? config.disabledTools.map(String) : [])
  const toolStatus = TOOL_FACTORIES.map(([name]) => ({ name, enabled: !disabled.has(name) }))
  const statusByName = new Map(toolStatus.map((status) => [status.name, status]))
  for (const [name, factory] of TOOL_FACTORIES) {
    if (disabled.has(name)) continue
    const status = statusByName.get(name)
    try {
      if (typeof ctx.tools.get === 'function' && ctx.tools.get(name) !== undefined) {
        ctx.logger?.warn?.(`dsh-search: tool "${name}" is already registered; skipping`)
        status.enabled = false
        status.reason = 'conflict'
        continue
      }
      ctx.effect(() => ctx.tools.register(factory(runtime)), `dsh-search: ${name} tool`)
    } catch (error) {
      ctx.logger?.warn?.(`dsh-search: could not register tool "${name}" (${error?.message ?? error})`)
      status.enabled = false
      status.reason = 'registration-failed'
    }
  }

  const handleSettings = createSettingsHandler({ ctx, runtime, tools: toolStatus })
  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: '/api/dsh-search',
    handler: handleSettings,
  }), 'dsh-search: settings routes')
}
