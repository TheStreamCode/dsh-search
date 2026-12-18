# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- **Quick Search** sidebar page showing the engine fallback order, credential status per keyed provider, masked previews and the optional tools.
- Per-provider forms to save, replace and remove Exa, Tavily and Brave API keys through the DSH credential center.
- Authenticated settings routes under `/api/dsh-search`: `GET /settings`, `PUT /settings/keys/<id>` and `DELETE /settings/keys/<id>`. Responses contain credential metadata only; submitted values are never echoed or logged.
- Client bundle manifest, sidebar registration and client smoke coverage.
- Settings routes accept only the authenticated owner principal; non-owner Peers receive 403.

## [1.0.0] - 2026-12-18

### Added

- `quick-search` provider for `ctx.web` with Exa, Tavily and Brave when their keys resolve, then keyless DuckDuckGo Lite and Bing fallback.
- In-memory result cache and per-engine cooldown, plus an eight-second per-engine request timeout.
- `quick_search`, `weather` and `scholar` tools; weather uses Open-Meteo and citation metadata uses OpenAlex.
- `engines`, `cacheTtlSeconds` and `disabledTools` configuration.
- Unit coverage for engine parsing, key resolution, fallback, cooldown, caching, cancellation and the HTTP layer.
