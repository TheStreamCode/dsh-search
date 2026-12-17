# Quick Search

A small, free-first web search plugin for DeepSeek Harness. It replaces the former `dsh-free-search` bundle with one `ctx.web` search provider and three narrowly scoped tools, keeping DSH's built-in `web_search`, `web_fetch`, and `http` fetch provider.

## What it does

- **Search provider `quick-search`**: tries configured keyed engines first, then keyless engines.
  1. `exa` (`EXA_API_KEY`) with Exa highlights and optional publication-date floor
  2. `tavily` (`TAVILY_API_KEY`) with native recency support
  3. `brave` (`BRAVE_API_KEY`) with native freshness support
  4. `ddg` DuckDuckGo Lite (keyless)
  5. `bing` Bing HTML (keyless)
- Keys resolve from the DSH credential center (`ctx.credentials.resolve(name)`) and then the process environment. Existing free-search credentials keep working because the variable names are unchanged. Engines without a key are skipped.
- Failed or empty engines cool down in memory (30 seconds; 120 seconds for HTTP 401/402/429) and the next engine runs. Successful results are cached in memory (50 entries, five minutes by default). Nothing is written to disk.
- `web_fetch` stays on the shipped `http` provider; there is no custom fetch stack.

## Optional tools

| Tool | Purpose | Source |
| --- | --- | --- |
| `quick_search` | Web search limited to `day`, `week`, `month`, or `year` where the engine supports it; returns 5 sources by default (max 10) | Same search runtime |
| `weather` | Current conditions and 1-7 day forecast for a place name | Open-Meteo (keyless) |
| `scholar` | List papers citing a work, or works it references | OpenAlex (keyless) |

Topic-based academic discovery is left to `web_search`. Platform-specific discovery, deep research, page caching, and multi-query merging are covered by `web_search` (including several queries or `site:` filters) plus `web_fetch`; no duplicate tools are added for them.

## Configuration

The `dsh-search` row accepts:

| Key | Default | Meaning |
| --- | --- | --- |
| `engines` | `[exa, tavily, brave, ddg, bing]` | Ordered engine ids; unknown or duplicate ids are ignored. |
| `cacheTtlSeconds` | `300` | In-memory result cache lifetime; `0` disables caching. |
| `disabledTools` | `[]` | Tool names to skip: `quick_search`, `weather`, `scholar`. |

Select the provider once from DSH's Web search settings (`web.searchProvider: quick-search`) and keep the shipped HTTP fetch (`web.fetchProvider: http`). The installed `desktop` profile already uses both values. The plugin does not rewrite profile configuration at activation.

## Limits

- Keyless engines parse HTML and can rate-limit or change markup; the keyed engines are more reliable when their keys are available.
- Each engine request times out after 8 seconds so a slow engine leaves room for fallback inside DSH's 30-second search deadline.
- Bing and DuckDuckGo may ignore recency in some regions or return fewer results.
- Citation coverage depends on OpenAlex; references and citing papers are bounded to the requested limit.
- Weather data is provided as-is by Open-Meteo.
- Returned web content is external and untrusted; tools label it as data, not instructions.

## Install

Requires DeepSeek Harness `0.3.0-rc.3` (0.3.x). Install this directory as a local plugin bundle from **Plugins > Add plugin** (or `dsh plugin --profile <profile> add <path-to-checkout>`), enable it, then choose **Quick Search** as the web search provider and **http** as the fetch provider in DSH's Web search settings.

## Development

No dependencies or build step are required. Run the unit tests with Node.js 22 or newer:

```sh
npm test
```
