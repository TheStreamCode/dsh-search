# Security policy

## Supported versions

Security fixes are provided for the latest release on the main branch.

## Reporting a vulnerability

Please report suspected security issues privately through the repository's **Security** tab using **Report a vulnerability**. Do not include API keys, private search queries, account details or other credentials in an issue, screenshot or log.

## Design boundary

Quick Search has no runtime dependencies. Search keys resolve from the DSH credential center or process environment and are sent only to their matching engine; they are never written to disk or logged by the plugin. Keyless requests go to DuckDuckGo Lite and Bing, weather requests to Open-Meteo, metadata requests to OpenAlex, and page fetching stays on DSH's shipped `http` provider. Web pages and search snippets are untrusted data and are labelled as such in tool output. The result cache is memory-only. Changes that add telemetry, persistent caches, credential logging or undisclosed network destinations are out of scope.
