## Context

The bot currently has a manually duplicated SteamDT/CSQAQ catalog and one process-local 15-minute cache. The latest Python MCP catalogs expose 13 SteamDT tools and 24 CSQAQ personal tools; the bot still exposes two CSQAQ trade tools that the MCP removed. Raw tool access provides breadth, but common high-level handlers bypass a unified rate-limit layer and several volatile endpoints are either uncached or cached too broadly.

QQ's current Agent integration is a message channel for runtimes such as OpenClaw and Hermes. One runtime must own the QQ Gateway connection. The market data layer therefore needs to remain independent of the final agent transport choice.

## Goals / Non-Goals

**Goals:**

- Match the complete personal-user catalogs and permanently exclude enterprise-only tools.
- Share provider results across users and process restarts with endpoint-appropriate freshness.
- Prevent request bursts across different cache keys from violating provider limits.
- Keep routine data lookup and formatting deterministic.
- Produce one structured multi-provider bundle that an agent can analyze without repeatedly rediscovering or refetching the same data.
- Remain deployable on an Alibaba Cloud host without a domain or inbound callback endpoint.

**Non-Goals:**

- Enabling any CSQAQ enterprise tool.
- Restoring deprecated CSQAQ trade-list endpoints.
- Binding to a specific LLM, OpenClaw, Hermes, or model API in this change.
- Claiming deterministic code can predict future prices.
- Running the Python MCP servers as child processes in this change; the TypeScript provider boundary remains replaceable.

## Decisions

1. Keep the TypeScript tool definitions as the runtime catalog and add an automated exact-name contract test against the reviewed MCP catalogs. This avoids machine-specific `D:\` paths in cloud deployment while detecting drift.

2. Introduce named execution policies selected by tool name/category rather than adding repeated TTL fields to every definition. Profiles are:
   - `none`: no cache for side effects such as `bind_local_ip`.
   - `realtime`: 30-second fresh TTL plus 90-second stale window for broad/index/homepage data.
   - `market`: 2-minute fresh TTL plus 10-minute stale window for prices, K-lines, exchange, charts, and monitoring data.
   - `standard`: 15-minute fresh TTL plus 1-hour stale window for search, details, ranks, and statistics.
   - `reference`: 6-hour fresh TTL plus 24-hour stale window for collections, series, case data, and style mappings.
   - `long`: 24-hour fresh TTL plus 7-day stale window for base data and stable inspect results.

3. Store each persistent entry as an independent JSON file under `.cache/query-cache/`, addressed by SHA-256 of the stable cache key. Use atomic temporary-file rename, a bounded 500-entry memory cache, and lazy disk reads. This avoids native SQLite dependencies while remaining safe for the single-process deployment.

4. Return stale data immediately inside the stale window and refresh it in the background through the same in-flight map. Failed provider envelopes are not cached. This favors low latency and prevents a transient provider failure from poisoning the cache.

5. Add a per-tool serialized rate limiter around the actual upstream loader. Conservative intervals include 1 second for SteamDT single-price calls, 60 seconds for SteamDT batch price calls, 500 ms for SteamDT K-line calls, and 500 ms as the default CSQAQ spacing. Requests that would wait longer than 10 seconds fail with a friendly busy error instead of exceeding QQ's reply window.

6. Route all provider-backed handlers through one `executeTool` function. Authorization and parameter validation remain at the command boundary; cache/rate behavior is centralized below it.

7. Add an analysis bundle composed of SteamDT price, 7-day average, item K-line, broad index, and CSQAQ search/detail/statistics. The bundle contains raw structured provider data plus cache metadata and no prediction. A downstream agent can interpret it later.

8. Keep full catalog access through `/steamdt` and `/csqaq`, and add `/snapshot` / `/分析数据` as the deterministic multi-provider handoff. Common user-friendly commands remain separate from low-level tools.

## Risks / Trade-offs

- [Disk cache can contain provider response data] -> Store only API results, never credentials, keep the directory gitignored, and avoid logging cache bodies.
- [Thirty-second index caching is not tick-level real time] -> Label responses as shared near-real-time data and expose cache age.
- [Background refresh errors could become unhandled] -> Catch and log only concise refresh failures.
- [A serialized limiter can delay replies] -> Cap local wait at 10 seconds and rely on stale cache where available.
- [Manual catalog can drift again] -> Exact-name tests fail when the reviewed MCP contract changes.
- [Agent handoff architecture is unresolved] -> Export a model-neutral bundle and decide the transport only after the user names the agent runtime.

## Migration Plan

1. Deploy catalog corrections and cache/rate infrastructure behind the existing commands.
2. Warm common entries naturally or through admin test queries; no cache migration is required.
3. Verify cache hits, stale refresh, and rate-limit behavior before enabling the analysis bundle for general users.
4. Roll back by disabling disk persistence and reverting the centralized executor; provider clients and commands remain compatible.

## Open Questions

- Which runtime will own the QQ Gateway in production: this bot, Hermes, OpenClaw, or another agent?
- If this bot owns the Gateway, what authenticated API or process protocol should be used to call the agent?
