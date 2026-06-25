## Why

The bot needs to expose the full personal-user surface of SteamDT and CSQAQ without turning every QQ message into a fresh upstream request or an expensive intelligent-agent turn. A shared data layer should answer routine queries deterministically, protect provider quotas, and prepare consistent market snapshots for an agent only when analysis or judgment is requested.

## What Changes

- Align the bot catalog with all 13 SteamDT tools and all 24 current CSQAQ personal-user tools.
- Remove the two deprecated CSQAQ trade tools and keep every enterprise-only CSQAQ tool hidden.
- Replace the single in-memory 15-minute policy with per-category cache profiles, disk persistence, stale-while-revalidate, successful-result-only caching, bounded memory, and in-flight deduplication.
- Add provider/tool rate-limit queues so requests for different keys cannot collectively exceed conservative local limits.
- Apply short shared caching to rapidly changing index/price data rather than issuing one upstream request per user message.
- Add deterministic high-level query and aggregation entry points for common item, index, K-line, detail, supply, case, collection, exchange, inventory, wear, and inspect workflows; retain raw tool access for the full catalog.
- Build a provider-neutral analysis data bundle that combines item prices, averages, K-line data, broad-market context, and CSQAQ details/statistics for an external intelligent agent.
- Defer the final agent transport adapter until the user chooses whether the QQ Gateway is owned by this bot, Hermes, OpenClaw, or another agent runtime.

## Capabilities

### New Capabilities

- `personal-market-tool-catalog`: Complete personal-user SteamDT and CSQAQ tool exposure with enterprise and deprecated tools excluded.
- `cached-provider-execution`: Persistent profile-based caching, stale-while-revalidate, request coalescing, and provider rate limiting.
- `market-query-orchestration`: Deterministic common-query routing and multi-provider aggregation without an agent round trip.
- `market-analysis-bundle`: Structured, model-neutral market context for a downstream intelligent agent to analyze.

### Modified Capabilities

None.

## Impact

- `src/cache.ts`, tool definitions, command routing, provider calls, response cache labels, and startup cache initialization.
- New rate-limit and market-data orchestration modules under `src/`.
- CSQAQ catalog removes `get_trade_list` and `get_trade_detail` because the current MCP no longer exposes them.
- Generated query cache files under `.cache/query-cache/`; no public callback, inbound port, or domain is introduced.
- Tests and `USER_GUIDE.md` gain cache-policy, tool-coverage, aggregation, and agent-boundary documentation.
