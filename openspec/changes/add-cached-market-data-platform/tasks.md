## 1. Tool Catalog

- [x] 1.1 Synchronize SteamDT and personal CSQAQ tool names with the reviewed MCP catalogs and remove deprecated trade tools.
- [x] 1.2 Add exact catalog contract tests that also verify enterprise tools remain excluded.

## 2. Cache and Rate Control

- [x] 2.1 Implement named cache profiles, persistent atomic entries, bounded memory, successful-result filtering, and stale-while-revalidate.
- [x] 2.2 Implement a per-tool serialized rate limiter with a bounded queue wait.
- [x] 2.3 Add a centralized provider executor that applies cache profiles, request coalescing, persistence, and rate limits.

## 3. Query and Analysis Orchestration

- [x] 3.1 Route provider-backed high-level commands through the centralized executor and expose cache freshness in replies.
- [x] 3.2 Implement a model-neutral multi-provider analysis bundle and `/snapshot` plus `/分析数据` entry points.
- [x] 3.3 Expand deterministic natural-language aliases for common K-line, detail, supply, case, collection, exchange, inventory, wear, and inspect workflows.

## 4. Operations and Verification

- [x] 4.1 Add cache/tool/analysis documentation, environment-independent deployment notes, and repository ignore rules.
- [x] 4.2 Add cache, rate-limit, catalog, and intent tests; run the full test/build suite and representative offline checks.
