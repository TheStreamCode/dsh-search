# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project uses [Semantic Versioning](https://semver.org/).

## [1.3.1] - 2026-12-29

### Fixed

- `scholar` now rejects a DOI URL with malformed percent-encoding using a clear `scholar:` error instead of a raw `URIError` from `decodeURIComponent`.

### Changed

- Removed the unnecessary `dsh.client.immediately` stage-one prefetch so the client bundle can run under DSH script isolation.
- Added `AGENTS.md`, `CODE_OF_CONDUCT.md`, `SUPPORT.md`, `TRADEMARKS.md` and `.editorconfig` to the npm package, so `npm run validate` passes from the unpacked tarball and the README document links resolve on npm.

## [1.3.0] - 2026-12-28

### Changed

- DSH `0.4.0-rc.1` compatibility: `engines.dsh` is now `^0.4.0-rc.1`; search-provider registration, tools, credential-center methods, routes and page slots were revalidated against DSH 0.4. Documentation targets DSH 0.4.
- CI workflows use `actions/checkout@v7` and `actions/setup-node@v7`.

## [1.2.2] - 2026-12-20

### Changed

- The README link to the Abyssal Whale theme now points to its scoped npm package (`@thestreamcode/dsh-abyssal-whale`).

## [1.2.1] - 2026-12-20

### Fixed

- Normalize Brave result titles and snippets to plain text (request `text_decorations=false`) and refuse redirects on the Brave request, like the other keyed engines.
- Resolve DuckDuckGo Lite redirect targets without decoding `uddg` twice, preserving encoded path and query separators.
- Treat the DSH credential service as authoritative when present: read the process environment directly only in profiles without a credential service, consistent with the credential center's launch-time snapshot and status display.
- Apply defaults for missing, null, empty or non-numeric integer settings instead of clamping them to the minimum; missing weather measurements and codes render as unavailable rather than zero or clear sky.
- Keep all weather HTTP attempts within the tool timeout budget and accept malformed upstream result entries without discarding valid ones.
- Enforce the requested limit for scholar citations when OpenAlex returns more entries than requested.
- Bound truncated text without splitting UTF-16 surrogate pairs, and do not decode numeric HTML entities into lone surrogates.
- Report a tool skipped because its name is already registered, or because registration failed, as unavailable on the settings page.
- Report a provider as unconfigured when the DSH credential center cannot describe it, instead of falling back to the process environment, so the settings page matches how searches resolve keys.

### Changed

- Use Exa's current `contents.highlights: true` request, request published dates from Tavily and apply strict publication-date filtering only for `day` and `week` recency (undated pages may appear for `month` and `year`), and clarify README limits for timeouts, recency, engine-list validation, cache TTL handling and credential sources.

## [1.2.0] - 2026-12-19

### Added

- Optional `baidu` search engine backed by Baidu Qianfan Web Search (`baidu_search_v2`), configured with `BAIDU_API_KEY` from the credential center or environment. It runs after Brave and before the keyless fallback, supports recency through a publication-date range, and has a Baidu API key card on the Quick Search page.

## [1.1.2] - 2026-12-19

### Added

- Original pixel-art cover artwork at the top of the README (`assets/cover.webp`), included in the npm package.

## [1.1.1] - 2026-12-19

### Changed

- Published from the `v1.1.1` tag by the GitHub Actions trusted-publishing workflow with npm provenance. No functional changes from 1.1.0.

## [1.1.0] - 2026-12-19

### Added

- **Quick Search** sidebar page showing the engine fallback order, credential status per keyed provider, masked previews and the optional tools.
- Per-provider forms to save, replace and remove Exa, Tavily and Brave API keys through the DSH credential center.
- Authenticated settings routes under `/api/dsh-search`: `GET /settings`, `PUT /settings/keys/<id>` and `DELETE /settings/keys/<id>`. Responses contain credential metadata only; submitted values are never echoed or logged.
- Client bundle manifest, sidebar registration and client smoke coverage.
- Settings routes accept only the authenticated owner principal; non-owner Peers receive 403.

### Security

- Credential values are accepted only when they are printable ASCII without whitespace and no longer than 4096 characters. The same check protects environment and `.env` fallbacks; invalid values are skipped and resolved-key text is redacted from runtime errors.

### Changed

- Saving or removing a key now invalidates the in-memory result cache and any engine cooldowns. The settings page recognises `file`, `env`, `project-env` and `user-env` sources, labels unusable values, guards refresh/save races and restores focus around the remove confirmation.
- The package is published as `@thestreamcode/dsh-search` with public npm metadata, trusted-publish workflow and registry installation documentation.

## [1.0.0] - 2026-12-18

### Added

- `quick-search` provider for `ctx.web` with Exa, Tavily and Brave when their keys resolve, then keyless DuckDuckGo Lite and Bing fallback.
- In-memory result cache and per-engine cooldown, plus an eight-second per-engine request timeout.
- `quick_search`, `weather` and `scholar` tools; weather uses Open-Meteo and citation metadata uses OpenAlex.
- `engines`, `cacheTtlSeconds` and `disabledTools` configuration.
- Unit coverage for engine parsing, key resolution, fallback, cooldown, caching, cancellation and the HTTP layer.
