# Agent instructions

Repository: dsh-search
Maintainer: Michael Gasperini (Mikesoft)

Quick Search is an unofficial DeepSeek Harness plugin for free-first web search. It registers a
`ctx.web` search provider, optional `quick_search`, `weather` and `scholar` tools, and a Quick
Search settings page for API keys and engine status. It keeps DSH's built-in `web_search`,
`web_fetch` and `http` fetch provider.

## Layout

- `index.js` - Host entry: provider, tools, owner-only settings routes.
- `lib/` - engines, HTTP layer, key resolution, search fallback, settings and tool definitions.
- `client.js` - Quick Search settings page, sidebar icon and locale dictionaries.
- `docs/REFERENCE.md` - detailed guide: engine order, settings API, optional tools, limits.
- `scripts/check.mjs` - manifest, docs, registration and route checks.
- `tests/` - `node:test` suite; new behavior needs a test.
- `.github/workflows/` - CI and trusted publishing; do not weaken checks or permissions.

## Commands

```sh
node scripts/check.mjs
node --test
```

`npm run validate` runs both. Requires Node.js 24; there are no dependencies to install.

## Constraints

- Keep changes focused; no drive-by refactors and no runtime dependencies.
- Keys resolve through the DSH credential center and are never echoed, returned, logged or placed in
  error messages; invalid or header-unsafe values are never sent.
- Saved keys persist only in the DSH credential center, never in plugin config or browser storage.
- Settings routes stay authenticated and owner-only; non-owner Peers receive 403.
- Tests must not need network access or real API keys; never commit credentials or private queries.
- Public documentation, comments and commit messages are in English (US). Releases are tag-driven;
  do not create tags or publish packages. Update `CHANGELOG.md` for user-facing changes.
- Run the checks above before proposing a change.
