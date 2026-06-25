# Repository Guidelines

## Project Overview

This is a TypeScript Node.js QQ bot for CS2 item queries. It connects to QQ Bot
Gateway over WebSocket, routes slash commands, and calls SteamDT plus CSQAQ APIs.

## Layout

- `src/index.ts` - Entry point: loads `.env` via `dotenv/config`, initializes
  SteamDT cache, obtains QQ access token, connects to gateway.
- `src/gateway.ts` - WebSocket connection, heartbeat, reconnects (exponential
  backoff, 4009=1s base, else 3s, max 30s), dispatch routing, and OpenAPI
  helpers. Auto-refreshes token on 401.
- `src/handler.ts` - Parses `/command args`, enforces reply windows (C2C: 60min,
  Group: 5min), routes to command handlers.
- `src/commands/index.ts` - Command implementations and `routeCommand` dispatch
  table. All user-facing commands are defined here.
- `src/auth.ts` - QQ `AppAccessToken` management with auto-refresh.
- `src/cache.ts` - In-memory key-value cache with in-flight request
  deduplication (only one API call per key at a time). Default TTL 15min.
- `src/args.ts` - Argument parsing (`key=value`, quoted strings, JSON, arrays,
  comma-separated), tool validation, and `notifyUrl` rejection.
- `src/format.ts` - Markdown escaping, money/percent formatting, output
  truncation (3600 char max).
- `src/types.ts` - All shared types (payloads, events, command context, tool
  definitions, message responses).
- `src/clients/steamdt.ts` - Wraps the sibling `../steamdt-mcp/src/lib.js`
  (loaded via `createRequire`). Defines `STEAMDT_TOOLS` registry.
- `src/clients/csqaq.ts` - Wraps CSQAQ HTTP endpoints. Defines `CSQAQ_TOOLS`
  registry and `CSQAQ_DISABLED_ENTERPRISE_TOOLS`.
- `build/` - TypeScript output, regenerated from `src/`.
- `.cache/` - Generated API/cache data.

## Commands

- `npm install` - Install dependencies.
- `npm run build` - TypeScript compilation; use as baseline verification.
- `npm start` - Run built bot (`node build/index.js`).
- `npm run dev` - Build and run.

No test script exists. `npm run build` is the only verification step.

## Environment

Required in `.env`:

- `QQ_APP_ID` / `QQ_APP_SECRET` - QQ bot credentials.
- `STEAMDT_API_KEY` - SteamDT API key.
- `CSQAQ_API_TOKEN` - CSQAQ API token.

Optional:

- `ADMIN_OPENID` / `ADMIN_OPENIDS` - Comma-separated admin user openids. Both
  env vars are checked. Required for admin-only tools and `forceRefresh`.

Do not print or commit secret values from `.env`.

## Key Behavioral Notes

- **Reply windows:** C2C messages older than 60 minutes are silently ignored;
  group messages older than 5 minutes are ignored. Always set a recent timestamp
  when testing.
- **Message format:** Use QQ markdown (`msg_type: 2`) for structured output,
  plain text (`msg_type: 0`) for short errors. Output is truncated at 3600 chars.
- **Cache behavior:** Default tools cache 15min in memory. Tools marked
  `cache: "none"` (`broad_index`, `homepage_data`, `index_detail`,
  `index_kline`, `bind_local_ip`) bypass cache. In-flight dedup ensures
  concurrent requests for the same key only hit the API once.
- **notifyUrl:** The bot has no public domain. Providing `notifyUrl` in any tool
  args triggers an error. It is also stripped from `callSteamDtTool` calls.
- **Admin check:** `isAdmin()` checks both `ADMIN_OPENID` and `ADMIN_OPENIDS`.
  `forceRefresh` on `steamdt_get_base_info` and all `highCost`/`adminOnly` tools
  require admin. Batch queries are capped at 5 items for non-admins.
- **Auth:** Token auto-refreshes before expiry. Gateway `sendOpenApi` retries
  once on 401 with a forced token refresh.
- **Gateway reconnect:** Exponential backoff: 4009 close code uses 1s base
  delay, other codes use 3s, max 30s. Session resume is attempted before falling
  back to full Identify.

## Code Conventions

- ESM (`"type": "module"`) with TypeScript `NodeNext` module resolution.
- Local imports must use `.js` extensions in TypeScript source.
- Keep source changes in `src/`; `build/` is generated.
- `src/clients/steamdt.ts` requires `../steamdt-mcp/src/lib.js` at runtime;
  verify that sibling path exists when debugging startup issues.
- New commands: add a handler function in `src/commands/index.ts` and register
  it in `commandMap`. Use existing tools from `STEAMDT_TOOLS` / `CSQAQ_TOOLS` or
  define new ones in the respective client file.
