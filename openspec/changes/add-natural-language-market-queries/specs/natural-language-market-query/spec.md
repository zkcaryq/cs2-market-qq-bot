## ADDED Requirements

### Requirement: Natural-language messages are routed
The bot SHALL process eligible C2C text and group @ text without requiring a leading slash, while preserving all existing slash-command behavior.

#### Scenario: Group user asks for the market index
- **WHEN** a group @ message contains `大盘` or an equivalent supported market phrase
- **THEN** the bot returns the current CS2 broad-market response through the existing group reply channel

#### Scenario: Existing slash command is used
- **WHEN** a user sends an existing slash command
- **THEN** the bot routes it through the existing command table without natural-language reinterpretation

### Requirement: Broad-market lookup is real time
The bot SHALL recognize common broad-market aliases and SHALL bypass the ordinary item cache when requesting broad-market data.

#### Scenario: Conversational broad-market phrase
- **WHEN** a user sends a supported phrase such as `现在大盘怎么样`
- **THEN** the bot calls the real-time broad-index provider and labels the response as real-time data

### Requirement: Item names support compact and fuzzy lookup
The bot SHALL normalize common query prefixes and compact mixed-language item text before searching the local SteamDT base-information cache.

#### Scenario: Compact item query has a clear match
- **WHEN** a user sends an item phrase that resolves to one exact item including its exterior
- **THEN** the bot returns current cross-platform price data and the seven-day average for that item

#### Scenario: Full compact query has no direct match
- **WHEN** a mixed Latin and Chinese query such as `USP次时代` has no direct match
- **THEN** the bot searches meaningful component terms and returns deduplicated candidate item names instead of failing silently

### Requirement: Ambiguous matches are not guessed
The bot SHALL avoid choosing an arbitrary exterior or item when multiple credible matches remain.

#### Scenario: Query omits exterior
- **WHEN** an item query matches multiple exterior variants
- **THEN** the bot lists at most five candidates and asks the user to send a more complete name

#### Scenario: No candidate exists
- **WHEN** neither the complete query nor fallback terms produce a candidate
- **THEN** the bot returns concise guidance with example natural-language queries

### Requirement: Reply and deployment constraints are preserved
The bot SHALL use only outbound WebSocket and HTTPS behavior and SHALL not require webhook or `notifyUrl` callbacks for natural-language queries.

#### Scenario: Natural query completes
- **WHEN** a natural-language query is handled
- **THEN** the reply uses the existing QQ message APIs within the passive-reply flow and no callback URL is created or requested

### Requirement: Simple QQ keywords bypass LLM routing
The bot SHALL handle supported simple QQ phrases through deterministic keyword routing, local scripts, cache, and provider aggregation without invoking an LLM.

#### Scenario: Simple keyword asks for a known data surface
- **WHEN** a user sends `今日行情`, `箱子收益`, `库存趋势`, or `搬砖机会`
- **THEN** the bot routes directly to the corresponding scripted handler and provider/cache layer

### Requirement: Complex analysis phrases produce data bundles
The bot SHALL treat future-looking or judgment-oriented phrases as complex analysis requests and SHALL prepare structured market data for an external agent or LLM rather than predicting directly in the script layer.

#### Scenario: User asks for future走势
- **WHEN** a user sends `<完整饰品名> 后续走势怎么样`
- **THEN** the bot resolves the concrete item and generates the same market analysis data bundle as `分析数据 <完整饰品名>`

#### Scenario: User asks whether to buy
- **WHEN** a user sends `建议买 <完整饰品名> 吗`
- **THEN** the bot generates factual market data and labels it as data for further agent analysis
