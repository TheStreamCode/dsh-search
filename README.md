# Quick Search: DeepSeek Harness plugin

[![CI](https://github.com/TheStreamCode/dsh-search/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/TheStreamCode/dsh-search/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@thestreamcode/dsh-search)](https://www.npmjs.com/package/@thestreamcode/dsh-search)
[![License: MIT](https://img.shields.io/badge/license-MIT-4d6bfe.svg)](LICENSE)

![Quick Search cover: a pixel-art whale beneath a glowing mint magnifying glass](assets/cover.webp)

**Quick Search is an unofficial DeepSeek Harness plugin for free-first web search.** It adds one `ctx.web` search provider, three narrowly scoped tools (`quick_search`, `weather` and `scholar`) and a **Quick Search** sidebar page for API keys and engine status. It keeps DSH's built-in `web_search`, `web_fetch` and `http` fetch provider.

It replaces the former `dsh-free-search` bundle; existing credentials keep working because the environment variable names are unchanged. It is not affiliated with or endorsed by DeepSeek or any search provider; see [TRADEMARKS.md](TRADEMARKS.md).

## Install

### From npm (recommended)

1. Open **Plugins** in the DSH sidebar.
2. Choose **Add plugin**.
3. Enter the package name and start the installation:

   ```text
   @thestreamcode/dsh-search
   ```

4. Choose **Quick Search** as the web search provider and **http** as the fetch provider in DSH's Web search settings (`web.searchProvider: quick-search`, `web.fetchProvider: http`).
5. Keep the installed bundle switched on. The **Quick Search** entry appears in the sidebar.

Opening **Plugins > Quick Search** asks DSH to check the registry for newer compatible versions; the bundle page has a **Versions** section with **Check again** and **Update**. Update replaces the installed version in place. This is an on-demand registry check, not a background auto-install. pnpm's configured release-age policy can delay a just-published version; it becomes available when that window passes.

### From source

For local development, pick this folder from disk in **Add plugin**. Local-folder installs are not updatable through the **Versions** section. There is no build step or runtime dependency. For a `web` profile the package can be installed with `dsh plugin --profile web add @thestreamcode/dsh-search`.

## Quick start

1. Install the plugin and select `quick-search` as the web search provider. Keyless DuckDuckGo Lite and Bing work immediately, with no account or key.
2. For more reliable results, open **Quick Search** in the sidebar and save keys for Exa, Tavily, Brave or Baidu Qianfan. A saved key takes precedence over an environment variable with the same name.
3. Ask the agent to search the web, or use `quick_search` in a preset that exposes it. Optional `weather` and `scholar` tools use the same configuration.
4. Remove a saved key from the page to fall back to an environment variable or to the keyless engines.

Detailed engine order, settings routes and tool behaviour are in [docs/REFERENCE.md](docs/REFERENCE.md).

## Features

- Free-first search provider `quick-search` that tries configured keyed engines before keyless DuckDuckGo Lite and Bing.
- Optional Exa, Tavily, Brave and Baidu Qianfan keys resolved through the DSH credential center, with a `process.env` fallback only when no credential service is available.
- Automatic fallback and cooldowns: failed or empty engines are skipped while a fresh engine remains, and successful results are cached in memory.
- Three optional tools: `quick_search` for recency-limited web results, `weather` from Open-Meteo and `scholar` citation and reference lookup from OpenAlex.
- A **Quick Search** page showing search order, key status, optional tool state and cache lifetime, with inline save and remove for keys.
- Owner-only settings routes under `/api/dsh-search`; responses contain metadata only and never echo submitted keys.
- No runtime dependencies, no telemetry and no storage of search history.
- Keeps DSH's shipped `web_search`, `web_fetch` and `http` fetch provider.

## Requirements and compatibility

- DeepSeek Harness `0.4.0-rc.1` (0.4.x); the package declares `engines.dsh: "^0.4.0-rc.1"`.
- Node.js 24 or newer; there are no runtime dependencies and no build step.
- Verified in DSH `0.4.0-rc.1` Web on Windows 11. Other hosts and platforms have not been verified.
- Network access is required for live search, weather and scholarly metadata. Keys are optional; DuckDuckGo Lite and Bing provide keyless fallback.

## Configuration

The `dsh-search` row accepts:

| Key | Default | Meaning |
| --- | --- | --- |
| `engines` | `[exa, tavily, brave, baidu, ddg, bing]` | Ordered engine ids; unknown or duplicate ids are ignored. An empty list or one with no known id falls back to this default order. |
| `cacheTtlSeconds` | `300` | In-memory result cache lifetime in seconds. Numeric values are rounded and clamped to 0-86400; `0` disables caching. Missing, blank or non-numeric values use the default. |
| `disabledTools` | `[]` | Tool names to skip: `quick_search`, `weather`, `scholar`. |

Select the provider once from DSH's Web search settings and keep the shipped HTTP fetch. The plugin does not rewrite profile configuration at activation. API keys are not part of this config row; manage them through the Quick Search page or the DSH credential center. The page is informational for engine order, tools and cache lifetime.

## Privacy and security

API keys are persisted only by the DSH credential center, never in plugin config or browser storage. The page holds a key in the password field only while it is being entered and clears it after a successful save; the Host route never echoes, returns, logs or places keys in error messages. The settings routes accept the authenticated owner principal only, and non-owner Peers receive 403. Searches send your query to the configured engines and to Open-Meteo or OpenAlex when those tools are used; returned web content is external and untrusted data. See [SECURITY.md](SECURITY.md) for private vulnerability reporting.

## Troubleshooting

- **Searches return no results.** Keyless engines parse HTML and can rate-limit or change markup; add a keyed engine or try again after the 30-second cooldown expires.
- **A newly exported environment variable is ignored.** The DSH credential center's environment layer is a launch-time snapshot; restart DSH after exporting it.
- **A key saved in the page has no effect.** A saved key takes precedence, but an empty or header-unsafe value is never sent; check the key status card and re-save the value.
- **`quick_search` is unavailable in Chat.** Since DSH 0.3.0-rc.2 the built-in Chat preset offers only `web_search` and `web_fetch`; use Standard mode or another preset that includes the optional tools.
- **A Baidu query returns little.** Baidu truncates queries to 72 characters and applies recency to publication dates; its own quota and terms apply.

## Development

Requires Node.js 24. There are no dependencies; scripts and tests ship in the npm package.

```sh
node scripts/check.mjs
node --test
```

`npm run validate` runs both. The checks cover the manifest, client bundle shape, module syntax, documentation and settings metadata. The tests cover engine parsing, payload normalization, key resolution, fallback, cooldown, caching, cancellation, the HTTP layer, teardown and settings routes with a fake credential store, plus client state; they need no network access or real API keys.

## Support

Usage questions belong in GitHub Discussions; defects belong in GitHub Issues. See [SUPPORT.md](SUPPORT.md).

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) for scope and checks. Release history is in [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE) © 2026 Michael Gasperini. This is an unofficial community plugin; see [TRADEMARKS.md](TRADEMARKS.md).

Maintained by Michael Gasperini (Mikesoft).
