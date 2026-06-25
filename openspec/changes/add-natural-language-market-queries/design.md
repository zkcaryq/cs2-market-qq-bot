## Context

The QQ Gateway currently forwards C2C and group @ messages to `src/handler.ts`, but the handler discards content unless it starts with `/`. The provider layer already supports a local SteamDT base-info search, live broad-market data, cached item prices, and concise QQ Markdown responses. Group replies must finish inside QQ's five-minute passive-reply window, and this deployment cannot rely on public callbacks.

## Goals / Non-Goals

**Goals:**

- Route short Chinese market phrases without an LLM or remote intent service.
- Answer broad-market aliases immediately from the uncached SteamDT broad-index API.
- Resolve compact item queries locally, avoid guessing ambiguous exteriors, and query price data only after a sufficiently clear match.
- Preserve slash commands and keep the provider boundary replaceable by the Python MCP servers later.
- Make the parser and fallback tokenization independently testable.

**Non-Goals:**

- Listening to ordinary group messages that do not @ the bot; QQ only delivers `GROUP_AT_MESSAGE_CREATE` for this scenario.
- Adding webhook, `notifyUrl`, or a public HTTP endpoint.
- Migrating the TypeScript runtime to Python or replacing the provider adapters with MCP stdio in this change.
- Free-form investment advice or LLM-generated market analysis.

## Decisions

1. Add a deterministic intent parser before the existing command router. Slash-prefixed content keeps the current path. Exact and phrase aliases map to `help` or `index`; all other reasonable short text becomes an item query. This is faster and more predictable than adding an LLM call to every group message.

2. Normalize whitespace and common query prefixes such as `查价`, `查询`, `帮我查一下`, and `搜索`. Market aliases include `大盘`, `大盘指数`, `市场行情`, and conversational variants such as `现在大盘怎么样`.

3. Use a two-stage item resolver. First run the existing local SteamDT search with the complete query. If it returns no result, split Latin/digit and Chinese runs (for example `USP次时代` -> `USP`, `次时代`) and search the more specific trailing terms. Dedupe candidates by `marketHashName`.

4. Query live/cached price and seven-day average only for a unique or exact match. When multiple exteriors or fallback candidates remain, return at most five candidate names and ask the user to include wear condition instead of silently choosing an arbitrary item.

5. Keep broad-index queries uncached. Continue using the existing 15-minute in-memory cache and in-flight deduplication for item price and average queries.

6. Use the existing QQ Markdown response path. The QQ Open Platform command configuration is optional discovery UI; recommend only `帮助`, `大盘`, and `查价`, while natural-language item names remain server-side behavior.

7. Keep a hard boundary between deterministic QQ bot work and future LLM work. Simple functions such as broad-market lookup, item price lookup, K-line, CSQAQ detail/supply, case ROI, collections, inventory trends, and exchange opportunities are keyword-routed and executed by scripts through the cached provider layer. Complex judgment phrases such as `帮我分析`, `后续走势怎么样`, or `建议买 ... 吗` route to the market snapshot/data-bundle path so an external agent or LLM can analyze facts without forcing every query through an LLM.

## Risks / Trade-offs

- [A short unrelated @ message may be treated as an item search] -> Reject empty/one-character/overlong input and return concise no-match guidance.
- [Fallback tokens can produce semantically conflicting candidates] -> Never fetch a price for fallback-only or multi-match results; present candidates explicitly.
- [The local base-info cache can be unavailable] -> Return a clear temporary-unavailable response and keep the existing startup cache initialization.
- [Provider migration is deferred] -> Keep natural routing dependent only on exported provider functions so a later MCP stdio adapter can replace the implementation without changing intent behavior.

## Migration Plan

1. Deploy the new parser and command helper without removing existing commands.
2. Configure optional QQ commands after the server-side behavior is verified in the sandbox.
3. Roll back by reverting the natural-route call in `src/handler.ts`; slash commands remain unaffected.

## Open Questions

- None required for the first release. More intents such as K-line, supply, and inventory monitoring can be added after observing real group phrasing.
