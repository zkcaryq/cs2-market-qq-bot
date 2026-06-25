## ADDED Requirements

### Requirement: Provider calls use profile-based caching
The bot SHALL assign provider tools to freshness profiles appropriate to their data volatility.

#### Scenario: Repeated market query is received
- **WHEN** multiple users request the same price, K-line, or index data within its fresh TTL
- **THEN** the bot returns the shared cached result without another upstream request

### Requirement: Cache survives process restart
The bot SHALL persist cacheable provider results under the local cache directory without persisting credentials.

#### Scenario: Bot restarts during a fresh cache period
- **WHEN** a previously cached key is requested after restart but before expiry
- **THEN** the bot loads and returns the persisted result without an upstream request

### Requirement: Stale data supports fast refresh
The bot SHALL return a successful stale entry within its stale window and SHALL trigger at most one background refresh for that key.

#### Scenario: Stale entry is requested concurrently
- **WHEN** several requests arrive for the same stale key
- **THEN** all requests receive the stale value promptly and only one upstream refresh runs

### Requirement: Failed responses do not poison the cache
The bot MUST NOT store failed provider envelopes as normal cache entries.

#### Scenario: Provider returns an application error
- **WHEN** a provider result indicates failure
- **THEN** the next request remains eligible to retry rather than receiving the failed result for the normal TTL

### Requirement: Provider calls are rate limited
The bot SHALL serialize upstream calls by tool/provider policy and SHALL reject excessive local queue delays before the QQ reply window is endangered.

#### Scenario: Different keys burst against one limited tool
- **WHEN** uncached calls for different keys arrive faster than the configured tool interval
- **THEN** the limiter spaces the upstream requests or returns a friendly busy error without exceeding the configured rate
