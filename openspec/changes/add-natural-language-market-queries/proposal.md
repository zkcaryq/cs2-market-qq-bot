## Why

The bot currently ignores every message that does not begin with `/`, which makes common group-chat lookups feel like operating an API wrapper. Users should be able to @ the bot and type short natural phrases such as `大盘` or `USP次时代`, then receive a fast, useful CS2 market answer.

## What Changes

- Accept natural-language text in C2C and group @ messages while preserving all existing slash commands.
- Recognize high-confidence market intents and aliases, starting with broad-market queries, help, and item price search.
- Resolve compact or fuzzy item names through the local SteamDT base-info search before requesting live price data.
- Return a direct price answer for a clear match, candidate suggestions for ambiguous matches, and actionable guidance when no match exists.
- Keep broad-market data uncached and reuse the existing short-lived cache policy for ordinary item price queries.
- Document the QQ group usage pattern and the small optional command set that can be configured in the QQ Open Platform console.

## Capabilities

### New Capabilities

- `natural-language-market-query`: Natural-language intent recognition, fuzzy CS2 item lookup, and concise QQ market responses.

### Modified Capabilities

None.

## Impact

- Message parsing and routing in `src/handler.ts`.
- New intent-routing code under `src/` and focused reusable command helpers in `src/commands/index.ts`.
- SteamDT search and price calls through the existing provider boundary; no public callback or `notifyUrl` dependency is introduced.
- User-facing instructions in `USER_GUIDE.md` and QQ Open Platform configuration guidance.
- Existing `/` commands remain compatible.
