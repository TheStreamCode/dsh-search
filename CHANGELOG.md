# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.0] - 2026-12-18

### Added

- `quick-search` provider for `ctx.web` with Exa, Tavily and Brave when their keys resolve, then keyless DuckDuckGo Lite and Bing fallback.
- In-memory result cache and per-engine cooldown, plus an eight-second per-engine request timeout.
- `quick_search`, `weather` and `scholar` tools; weather uses Open-Meteo and citation metadata uses OpenAlex.
- `engines`, `cacheTtlSeconds` and `disabledTools` configuration.
- Unit coverage for engine parsing, key resolution, fallback, cooldown, caching, cancellation and the HTTP layer.
