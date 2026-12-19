# Contributing to Quick Search

Thanks for helping improve Quick Search. Bug reports, engine updates and focused tool fixes are welcome.

## Scope

Quick Search is a free-first web search provider and a few small tools for DeepSeek Harness. Changes should preserve that scope:

- Exa, Tavily and Brave are used only when their keys resolve; DuckDuckGo Lite and Bing remain keyless fallbacks;
- DSH's built-in `web_search` and `web_fetch` stay the primary path, with the shipped `http` fetch provider;
- API keys go only through the DSH credential center or the environment, never into plugin config, logs or a plugin-owned store; no disk cache, telemetry or duplicate research tools;
- no runtime dependencies or build step.

Engine adapters, fallback, timeouts, caching, result quality, tests and documentation are in scope. New behaviour should not require a real API key or live network call in tests.

## Development

Use Node.js 24. There is nothing to install.

```sh
node scripts/check.mjs
node --test
```

`npm run validate` runs both. The tests use mocked HTTP responses and synthetic HTML; keep them offline and deterministic. When changing a provider request or response parser, note the documented API contract in the pull request.

## Pull requests

- Open an issue before larger engine or routing changes.
- Keep a pull request focused on one concern.
- Update `CHANGELOG.md` for user-facing changes.
- Never include API keys, private queries or account details in issues, logs, screenshots or commits.
- Do not weaken tests or validation to make a change pass.

## Releases

Releases are made from `main`. Update the package version and `CHANGELOG.md`, run `npm run validate`, commit, push, then push the matching `vX.Y.Z` tag. A pushed tag runs `.github/workflows/publish.yml`, which validates the tagged tree and publishes the package to npm through GitHub Actions OIDC trusted publishing. No npm token is stored in the repository. Configure the package's trusted publisher for workflow `publish.yml` in repository `TheStreamCode/dsh-search`; use `npm trust github` or the package settings on npmjs.com if the workflow filename changes. Never move a published tag or reuse a published version. After npm accepts the version, create the GitHub release. DSH users installed from npm get the new version through the built-in **Versions** section.

## License

By contributing code or documentation, you agree that your contributions are licensed under the [MIT License](LICENSE).
