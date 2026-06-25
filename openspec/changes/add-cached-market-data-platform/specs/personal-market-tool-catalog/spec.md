## ADDED Requirements

### Requirement: SteamDT personal catalog is complete
The bot SHALL expose all 13 tools present in the reviewed SteamDT MCP catalog.

#### Scenario: SteamDT tool list is requested
- **WHEN** a user or agent requests the SteamDT catalog
- **THEN** the response contains the complete reviewed set of 13 SteamDT tool names

### Requirement: CSQAQ personal catalog is complete
The bot SHALL expose all 24 tools present in the reviewed personal-user CSQAQ MCP catalog.

#### Scenario: CSQAQ tool list is requested
- **WHEN** a user or agent requests the CSQAQ catalog
- **THEN** the response contains the complete reviewed set of 24 personal tool names

### Requirement: Enterprise and deprecated tools are unavailable
The bot MUST hide enterprise-only CSQAQ tools and MUST NOT expose the removed `get_trade_list` or `get_trade_detail` tools.

#### Scenario: Enterprise tool is requested
- **WHEN** any user requests an enterprise-only tool
- **THEN** the bot refuses the call without sending a CSQAQ API request

#### Scenario: Deprecated trade tool is requested
- **WHEN** any user requests a removed trade tool
- **THEN** the bot reports that the tool is unavailable without sending a CSQAQ API request
