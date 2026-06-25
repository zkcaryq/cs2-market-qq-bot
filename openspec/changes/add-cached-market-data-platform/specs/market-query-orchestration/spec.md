## ADDED Requirements

### Requirement: Routine queries bypass the intelligent agent
The bot SHALL answer supported factual market queries using deterministic routing, provider data, caching, and formatting without invoking an intelligent agent.

#### Scenario: User asks for price or index data
- **WHEN** a message maps to a supported price, index, K-line, detail, supply, case, collection, exchange, inventory, wear, or inspect workflow
- **THEN** the bot performs the corresponding deterministic data operation and returns the result directly

### Requirement: Full catalog remains reachable
The bot SHALL retain provider-specific raw tool commands for personal-user functions that do not have a dedicated high-level intent.

#### Scenario: Agent requests an uncommon public tool
- **WHEN** the agent calls a valid personal SteamDT or CSQAQ tool with valid arguments
- **THEN** the bot executes it through the same cache and rate-limit layer

### Requirement: Aggregated results identify freshness
The bot SHALL include cache freshness or data age information in deterministic responses.

#### Scenario: Cached result is returned
- **WHEN** a high-level query uses fresh or stale cached data
- **THEN** the response identifies that it is cached and provides a meaningful age or freshness label
