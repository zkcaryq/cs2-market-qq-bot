## 1. Intent Parsing

- [x] 1.1 Add a deterministic natural-language intent parser with market aliases, query-prefix cleanup, and mixed-language fallback tokenization.
- [x] 1.2 Add focused tests for broad-market phrases, help phrases, compact item names, slash-command exclusion, and invalid input.

## 2. Query Routing

- [x] 2.1 Route eligible C2C and group @ text through the natural-language path while preserving reply windows and slash commands.
- [x] 2.2 Implement broad-market, exact item price, ambiguous candidate, fallback candidate, and no-match responses using the existing provider/cache boundary.

## 3. User Guidance

- [x] 3.1 Update in-bot help and `USER_GUIDE.md` with natural-language examples and minimal QQ Open Platform command configuration guidance.

## 4. Verification

- [x] 4.1 Run the automated parser tests and TypeScript build, then verify representative routing cases without exposing credentials.

## 5. Keyword / Agent Boundary

- [x] 5.1 Expand deterministic keyword aliases for simple QQ functions and route future-looking analysis phrases to the snapshot data-bundle path.
- [x] 5.2 Update in-bot/user docs to state that simple functions run by script/cache while complex judgment is for an external agent or LLM.
