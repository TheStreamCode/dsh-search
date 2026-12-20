# Quick Search: DeepSeek Harness plugin

[![CI](https://github.com/TheStreamCode/dsh-search/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/TheStreamCode/dsh-search/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@thestreamcode/dsh-search)](https://www.npmjs.com/package/@thestreamcode/dsh-search)
[![License: MIT](https://img.shields.io/badge/license-MIT-4d6bfe.svg)](LICENSE)

![Quick Search cover: a pixel-art whale beneath a glowing mint magnifying glass](assets/cover.webp)

**Quick Search is an unofficial DeepSeek Harness plugin for small, free-first web search.** It replaces the former `dsh-free-search` bundle with one `ctx.web` search provider, three narrowly scoped tools, and a **Quick Search** sidebar page for API keys and engine settings. It keeps DSH's built-in `web_search`, `web_fetch`, and `http` fetch provider.

## At a glance

| | |
| --- | --- |
| Package | `@thestreamcode/dsh-search` 1.2.0 |
| Distribution | npm (`@thestreamcode/dsh-search`), with GitHub and release tarball fallbacks |
| Type | DeepSeek Harness Host + Client plugin bundle |
| Verified with | DSH `0.3.0-rc.4` Desktop on Windows 11 |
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

The page is informational for engine order, tools and cache lifetime; those fields stay in the `dsh-search` row configuration described below. It does not rewrite profile configuration.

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
| `engines` | `[exa, tavily, brave, baidu, ddg, bing]` | Ordered engine ids; unknown or duplicate ids are ignored. An empty list or one with no known id falls back to this default order. |
| `cacheTtlSeconds` | `300` | In-memory result cache lifetime in seconds. Numeric values are rounded and clamped to 0-86400; `0` disables caching. Missing, blank or non-numeric values use the default. |
| `disabledTools` | `[]` | Tool names to skip: `quick_search`, `weather`, `scholar`. |

Select the provider once from DSH's Web search settings (`web.searchProvider: quick-search`) and keep the shipped HTTP fetch (`web.fetchProvider: http`). The installed `desktop` profile already uses both values. The plugin does not rewrite profile configuration at activation. API keys are not part of this config row; manage them through the Quick Search page or the DSH credential center.

## Requirements and compatibility

- DeepSeek Harness `0.3.0-rc.4` (0.3.x); the package declares `engines.dsh: "^0.3.0-rc.4"`.
- Node.js 24 or newer, as declared by `engines.node`; there are no runtime dependencies.
- Verified in DSH Desktop on Windows 11. Other hosts and platforms have not been verified.
- Network access is required for live search, weather and scholarly metadata. Keys are optional; DuckDuckGo Lite and Bing provide keyless search fallback.

## Install

### From npm (recommended)

1. Open **Plugins** in the DSH sidebar.
2. Choose **Add plugin**.
3. Enter the package name and start the installation:

   ```text
   @thestreamcode/dsh-search
   ```

4. Choose **Quick Search** as the web search provider and **http** as the fetch provider in DSH's Web search settings (`web.searchProvider: quick-search`, `web.fetchProvider: http`). The installed `desktop` profile already uses both values.
5. Keep the installed bundle switched on. The **Quick Search** entry appears in the sidebar alongside Translator and Memory.

The npm install is the updatable distribution. Opening **Plugins > Quick Search** asks DSH to check the registry for newer compatible versions; the bundle page has a **Versions** section with **Check again** and **Update**. Update replaces the installed version in place, without a manual uninstall. DSH reports when a reload or restart is needed. This is an on-demand registry check, not a background auto-install. pnpm's configured release-age policy can delay a just-published version; it becomes available when that window passes.

### From source

For local development, pick this folder from disk in **Add plugin**. Local-folder installs are not updatable through the npm **Versions** section, so switch to the npm package for updates. There is no build step or runtime dependency. For a `web` profile the same npm package can be installed from a terminal with `dsh plugin --profile web add @thestreamcode/dsh-search`.

## Limits

- Keyless engines parse HTML and can rate-limit or change markup; the keyed engines are more reliable when their keys are available.
- Each engine HTTP attempt times out after 8 seconds. DuckDuckGo Lite retries once, after a 250 ms pause on an empty page or immediately on HTTP 429/5xx, so a long chain of fallbacks can still reach DSH's overall search deadline (30 seconds by default), which cancels the request instead of waiting indefinitely. The provider caps a search at 20 results; `quick_search` returns at most 10 and `web_search` normally requests at most 10.
- Baidu Qianfan queries are truncated by Baidu to 72 characters (double-width characters count twice), and its recency filter applies to publication dates. Availability, quota and results are governed by Baidu.
- Bing ignores recency; DuckDuckGo Lite sends its `df` filter but may ignore it or return fewer results in some regions.
- Tavily recency: undated pages are excluded for `day` and `week`, and may appear for `month` and `year`.
- Citation coverage depends on OpenAlex; references and citing papers are bounded to the requested limit (1-15).
- Weather data is provided as-is by Open-Meteo; the forecast is 1-7 days.
- Returned web content is external and untrusted; tools label it as data, not instructions.
- Since DSH 0.3.0-rc.2 the built-in Chat preset offers only `web_search` and `web_fetch`; `quick_search`, `weather` and `scholar` are available in Standard mode or in any preset and scope that includes them, not in Chat.
- Saving or removing a key through the page clears cached answers and cooldowns. External credential edits (credential-file reload or `.env` changes) are picked up by later credential resolutions, but already-cached answers are not invalidated and expire normally. The DSH credential center's environment layer is a launch-time snapshot, so a variable exported after startup requires a restart; the direct `process.env` fallback used without a credential service is read per search.

## Development

Requires Node.js 24. There are no dependencies; scripts and tests ship in the npm package, so the same checks run from an unpacked release tarball.

```sh
node scripts/check.mjs
node --test
```

`npm run validate` runs both. The checks cover the manifest, client bundle shape, module syntax, docs and read-only settings metadata. The tests cover engine parsing, malformed payload normalization, key resolution, fallback, cooldown, caching, cancellation, the HTTP layer, teardown and the settings routes with a fake credential store, plus a client smoke state. They do not need network access or real API keys. Please also check UI changes in a real DSH client, with the DSH version, operating system and window size in the pull request.

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution scope and checks, [CHANGELOG.md](CHANGELOG.md) for release history and [SECURITY.md](SECURITY.md) for private vulnerability reports.

## More DeepSeek Harness projects by TheStreamCode

Other unofficial projects from the same author:

- [Translator](https://github.com/TheStreamCode/dsh-translator) ([npm](https://www.npmjs.com/package/@thestreamcode/dsh-translator)): a Translator sidebar page that translates between 187 languages with the active chat model, streaming output and bounded rolling history.
- [Memory](https://github.com/TheStreamCode/dsh-memory) ([npm](https://www.npmjs.com/package/@thestreamcode/dsh-memory)): curated cross-session memory with one `memory` tool, automatic prompt recall and a sidebar page for editing notes.
- [Prompt Enhancer](https://github.com/TheStreamCode/dsh-prompt-enhancer) ([npm](https://www.npmjs.com/package/@thestreamcode/dsh-prompt-enhancer)): rewrites a composer draft with the chat model or a pinned model, using recent chat context, an editable system prompt and a sidebar page.
- [Pod](https://github.com/TheStreamCode/dsh-pod) ([npm](https://www.npmjs.com/package/@thestreamcode/dsh-pod)): a local crew of custom expert agents with direct chats, private memory, opt-in routines, Gaze 3D portraits, slash-command teams and native Agent Teams delegation.
- [Muse Code for DeepSeek Harness](https://github.com/TheStreamCode/dsh-muse-code) ([npm](https://www.npmjs.com/package/@thestreamcode/dsh-muse-code)): Meta Muse Code subscription provider and device-code sign-in for DeepSeek Harness.
- [Abyssal Whale](https://github.com/TheStreamCode/deepseek-harness-theme-abyssal-whale) ([npm](https://www.npmjs.com/package/@thestreamcode/dsh-abyssal-whale)): an OLED-first static pixel-art theme with whale artwork and cobalt accents.

## License

[MIT](LICENSE) © 2026 Michael Gasperini.

This is an unofficial community plugin. It is not affiliated with or endorsed by DeepSeek. DeepSeek and DeepSeek Harness are trademarks of their respective owners.

