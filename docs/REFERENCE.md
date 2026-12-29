# Quick Search reference

Detailed behaviour of Quick Search: the search provider, the settings page and routes, optional
tools, limits and files. For install, configuration and troubleshooting, see the [README](../README.md).

## At a glance

| | |
| --- | --- |
| Package | `@thestreamcode/dsh-search` |
| Type | DeepSeek Harness Host + Client plugin bundle |
| Verified with | DSH `0.4.0-rc.1` Web on Windows 11 |
| Runtime dependencies | None |
| Network calls | Configured search engines and the weather or scholar endpoints when those tools are used |
| Sidebar page | **Quick Search**, id `search`, after Translator and Memory |
| Profile selection | `web.searchProvider: quick-search`, `web.fetchProvider: http` |

## What it does

- **Search provider `quick-search`**: tries configured keyed engines first, then keyless engines.
  1. `exa` (`EXA_API_KEY`) with Exa highlights and optional publication-date floor
  2. `tavily` (`TAVILY_API_KEY`) with native recency support
  3. `brave` (`BRAVE_API_KEY`) with native freshness support
  4. `baidu` (`BAIDU_API_KEY`) through Baidu Qianfan Web Search (`baidu_search_v2`), with optional recency as a publication-date range
  5. `ddg` DuckDuckGo Lite (keyless)
  6. `bing` Bing HTML (keyless)
- Keys resolve through the DSH credential center (`ctx.credentials.resolve(name)`), which layers its stored file, launch environment, project `.env` and harness-home `.env`. Only when no credential service is available does the plugin read the process environment directly. Existing free-search credentials keep working because the variable names are unchanged. Engines without a usable key are skipped; invalid or header-unsafe values are never sent.
- Failed or empty engines cool down in memory (30 seconds; 120 seconds for HTTP 401/402/429) and the next engine runs. Cooling engines are skipped while a fresh engine remains; when every configured engine is cooling down, the next search tries the whole order again. Successful results are cached in memory (50 entries, five minutes by default). Nothing is written to disk except keys saved through the credential center.
- `web_fetch` stays on the shipped `http` provider; there is no custom fetch stack.

Baidu Qianfan is optional and useful for Chinese-language results. Create an API key in the Baidu Qianfan console and save it as `BAIDU_API_KEY` in the Quick Search page. Baidu's own quota, billing and usage terms apply.

## Quick Search settings page

Open **Quick Search** in the DSH sidebar. The page reads the active plugin state and shows:

- **Search order**: the configured engine order, with each keyed engine marked as key ready or needing a key, and keyless engines marked as needing no key.
- **API keys**: one card for Exa, Tavily, Brave and Baidu. Each card shows whether the key is not set, set in the environment, or saved in the DSH credential center (with the masked preview from `describe`). You can paste a key to save or replace it, and remove a saved key after an inline confirmation.
- **Optional tools**: the three tools this plugin offers, with their enabled or disabled state from configuration, or a skipped state when a tool name was already registered or registration failed.
- **Cache summary**: the current in-memory cache lifetime.

Saving a key calls `ctx.credentials.set(envName, value)`; the secret is persisted only by the DSH credential center, not in plugin config or browser storage. While it is being entered the password field necessarily holds it transiently in page memory, and the field is cleared after a successful save. A saved key takes precedence over an environment variable with the same name. Removing it through the page removes only the stored key, so an environment fallback can apply again. Changes invalidate cached answers and cooldowns and take effect on the next search without restarting the plugin.

The Host half adds an authenticated, owner-only prefix route under `/api/dsh-search` using the same Web server auth as the other plugin pages. Requests from a non-owner Peer receive 403 before any credential metadata is read or written.

| Method and path | Purpose |
| --- | --- |
| `GET /api/dsh-search/settings` | Provider credential metadata, engine order, cache lifetime, tool state and credential-center availability |
| `PUT /api/dsh-search/settings/keys/<id>` | Save a key for `exa`, `tavily`, `brave` or `baidu` |
| `DELETE /api/dsh-search/settings/keys/<id>` | Remove the stored key and report the resulting status |

Responses contain only metadata (`configured`, `source`, optional `masked`, and whether the value is header-safe). Submitted values are never echoed, returned, logged or placed in error messages. Keys are never returned by this API; search operations still resolve them inside the Host.

The page is informational for engine order, tools and cache lifetime; those fields stay in the `dsh-search` row configuration described in the README. It does not rewrite profile configuration.

## Optional tools

| Tool | Purpose | Source |
| --- | --- | --- |
| `quick_search` | Web search limited to `day`, `week`, `month`, or `year` where the engine supports it; returns 5 sources by default (max 10) | Same search runtime |
| `weather` | Current conditions and 1-7 day forecast for a place name | Open-Meteo (keyless) |
| `scholar` | List papers citing a work, or works it references | OpenAlex (keyless) |

Topic-based academic discovery is left to `web_search`. Platform-specific discovery, deep research, page caching and multi-query merging are covered by `web_search` (including several queries or `site:` filters) plus `web_fetch`; no duplicate tools are added for them.

## Limits

- Keyless engines parse HTML and can rate-limit or change markup; the keyed engines are more reliable when their keys are available.
- Each engine HTTP attempt times out after 8 seconds. DuckDuckGo Lite retries once, after a 250 ms pause on an empty page or immediately on HTTP 429/5xx, so a long chain of fallbacks can still reach DSH's overall search deadline (30 seconds by default), which cancels the request instead of waiting indefinitely. The provider caps a search at 20 results; `quick_search` returns at most 10 and `web_search` normally requests at most 10.
- Baidu Qianfan queries are truncated by Baidu to 72 characters (double-width characters count twice), and its recency filter applies to publication dates. Availability, quota and results are governed by Baidu.
- Bing ignores recency; DuckDuckGo Lite sends its `df` filter but may ignore it or return fewer results in some regions.
- Tavily recency: undated pages are excluded for `day` and `week`, and may appear for `month` and `year`.
- Citation coverage depends on OpenAlex; references and citing papers are bounded to the requested limit (1-15). A DOI URL with malformed percent-encoding is rejected with a `scholar:` error instead of a raw `URIError`.
- Weather data is provided as-is by Open-Meteo; the forecast is 1-7 days.
- Returned web content is external and untrusted; tools label it as data, not instructions.
- Since DSH 0.3.0-rc.2 the built-in Chat preset offers only `web_search` and `web_fetch`; `quick_search`, `weather` and `scholar` are available in Standard mode or in any preset and scope that includes them, not in Chat.
- Saving or removing a key through the page clears cached answers and cooldowns. External credential edits (credential-file reload or `.env` changes) are picked up by later credential resolutions, but already-cached answers are not invalidated and expire normally. The DSH credential center's environment layer is a launch-time snapshot, so a variable exported after startup requires a restart; the direct `process.env` fallback used without a credential service is read per search.

## Files

| File | Role |
| --- | --- |
| [`index.js`](../index.js) | Host entry: provider, tools and owner-only routes |
| [`lib/`](../lib) | Engines, HTTP layer, keys, search runtime, settings and tool definitions |
| [`client.js`](../client.js) | Quick Search settings page, sidebar icon and locale dictionaries |
| [`cordis.patch.yml`](../cordis.patch.yml) | Bundle patch with default configuration |
| [`locale/en.json`](../locale/en.json) | Plugin page title and description |
| [`scripts/check.mjs`](../scripts/check.mjs) | Manifest, documentation and registration checks |
| [`tests/`](../tests) | Search, settings and client tests using only Node built-ins |

## Related projects

Other unofficial DeepSeek Harness projects from the same author:

- [Translator](https://github.com/TheStreamCode/dsh-translator): translate between 187 languages with the active chat model.
- [Memory](https://github.com/TheStreamCode/dsh-memory): curated cross-session memory with automatic prompt recall.
- [Prompt Enhancer](https://github.com/TheStreamCode/dsh-prompt-enhancer): rewrite a composer draft with the chat model or a pinned model.
- [Pod](https://github.com/TheStreamCode/dsh-pod): a local crew of custom expert agents with direct chats and slash-command teams.
- [Muse Code for DeepSeek Harness](https://github.com/TheStreamCode/dsh-muse-code): Meta Muse Code subscription provider and device-code sign-in.
- [Abyssal Whale](https://github.com/TheStreamCode/deepseek-harness-theme-abyssal-whale): an OLED-first static pixel-art theme with whale artwork and cobalt accents.
