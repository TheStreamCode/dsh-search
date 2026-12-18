# Quick Search: DeepSeek Harness plugin

[![CI](https://github.com/TheStreamCode/dsh-search/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/TheStreamCode/dsh-search/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-4d6bfe.svg)](LICENSE)

**Quick Search is an unofficial DeepSeek Harness plugin for small, free-first web search.** It replaces the former `dsh-free-search` bundle with one `ctx.web` search provider and three narrowly scoped tools, keeping DSH's built-in `web_search`, `web_fetch`, and `http` fetch provider.

## At a glance

| | |
| --- | --- |
| Package | `@local/dsh-search` 1.0.0 |
| Distribution | Local plugin bundle in this private, pre-release repository; no npm package yet |
| Type | DeepSeek Harness Host-only plugin bundle |
| Verified with | DSH `0.3.0-rc.3` Desktop on Windows 11 |
| Runtime dependencies | None |
| Network calls | Configured search engines and the weather or scholar endpoints when those tools are used |
| Profile selection | `web.searchProvider: quick-search`, `web.fetchProvider: http` |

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

## Requirements and compatibility

- DeepSeek Harness `0.3.0-rc.3` (0.3.x); the package declares `engines.dsh: "^0.3.0-rc.3"`.
- Verified in DSH Desktop on Windows 11. Other hosts and platforms have not been verified.
- Network access is required for live search, weather and scholarly metadata. Keys are optional; DuckDuckGo Lite and Bing provide keyless search fallback.

## Install

Open **Plugins** in DSH, choose **Add plugin**, and pick this folder from disk. When the plugin manager is available in a DSH session, install the bundle from the absolute path of this folder and enable the `dsh-search` row it creates. Then choose **Quick Search** as the web search provider and **http** as the fetch provider in DSH's Web search settings. There is no npm package, dependency or build step.

## Limits

- Keyless engines parse HTML and can rate-limit or change markup; the keyed engines are more reliable when their keys are available.
- Each engine request times out after 8 seconds so a slow engine leaves room for fallback inside DSH's 30-second search deadline.
- Bing and DuckDuckGo may ignore recency in some regions or return fewer results.
- Citation coverage depends on OpenAlex; references and citing papers are bounded to the requested limit.
- Weather data is provided as-is by Open-Meteo.
- Returned web content is external and untrusted; tools label it as data, not instructions.

## Development

Requires Node.js 24. There is nothing to install.

```sh
node scripts/check.mjs
node --test
```

`npm run validate` runs both. The checks cover the manifest, docs, module syntax and host-only bundle shape. The tests cover engine parsing, key resolution, fallback, cooldown, caching, cancellation and the HTTP layer with mocked responses. They do not need network access or real API keys.

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution scope and checks, [CHANGELOG.md](CHANGELOG.md) for release history and [SECURITY.md](SECURITY.md) for private vulnerability reports.

## License

[MIT](LICENSE) © 2026 Michael Gasperini.

This is an unofficial community plugin. It is not affiliated with or endorsed by DeepSeek. DeepSeek and DeepSeek Harness are trademarks of their respective owners.
