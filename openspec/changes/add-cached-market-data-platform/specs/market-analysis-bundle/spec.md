## ADDED Requirements

### Requirement: Analysis bundle combines both providers
The bot SHALL build a structured item analysis bundle from SteamDT prices, average, item K-line, broad index, and available CSQAQ detail/statistics.

#### Scenario: Unique item is requested for analysis
- **WHEN** `/snapshot` or `/分析数据` resolves one item
- **THEN** the bot returns a combined, timestamped data bundle using cached provider execution

### Requirement: Bundle contains data but no prediction
The deterministic bundle MUST distinguish measured provider data from agent-authored interpretation and MUST NOT claim future price certainty.

#### Scenario: Bundle is rendered to QQ
- **WHEN** the bundle is sent to a user or downstream agent
- **THEN** it contains factual context and a note that trend judgment belongs to the intelligent agent

### Requirement: Agent transport remains replaceable
The analysis bundle SHALL be represented by a provider-neutral TypeScript interface independent of QQ, OpenClaw, Hermes, or a model vendor.

#### Scenario: Agent adapter is added later
- **WHEN** a production agent runtime is selected
- **THEN** the adapter can consume the existing bundle without changing provider, cache, or aggregation logic
