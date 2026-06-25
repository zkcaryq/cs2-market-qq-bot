import assert from "node:assert/strict";
import test from "node:test";

import { STEAMDT_TOOLS } from "../build/clients/steamdt.js";
import {
  CSQAQ_DEPRECATED_TOOLS,
  CSQAQ_DISABLED_ENTERPRISE_TOOLS,
  CSQAQ_TOOLS,
} from "../build/clients/csqaq.js";
import { getToolExecutionPolicy } from "../build/tool-policy.js";

const EXPECTED_STEAMDT = [
  "steamdt_get_base_info",
  "steamdt_search_item_by_name",
  "steamdt_get_price_single",
  "steamdt_get_price_batch",
  "steamdt_get_price_avg7d",
  "steamdt_get_item_kline",
  "steamdt_get_broad_kline",
  "steamdt_get_broad_index",
  "steamdt_get_wear_by_inspect_url",
  "steamdt_get_wear_by_asmd",
  "steamdt_get_inspect_by_url",
  "steamdt_get_inspect_by_asmd",
  "steamdt_special_styles",
].sort();

const EXPECTED_CSQAQ_PERSONAL = [
  "bind_local_ip",
  "get_homepage_data",
  "get_index_detail",
  "get_index_kline",
  "search_items",
  "suggest_items",
  "get_item_list",
  "get_rank_list",
  "get_item_detail",
  "get_item_statistic",
  "get_prices_by_hash",
  "get_item_chart",
  "get_series_detail",
  "get_exchange_detail",
  "get_monitor_trends",
  "get_item_holders",
  "get_task_info",
  "get_task_dynamics",
  "get_task_inventory",
  "get_task_snapshots",
  "get_case_roi_list",
  "get_case_roi_trend",
  "get_collections",
  "get_collection_items",
].sort();

test("SteamDT catalog matches the reviewed MCP contract", () => {
  assert.deepEqual(STEAMDT_TOOLS.map((tool) => tool.name).sort(), EXPECTED_STEAMDT);
});

test("CSQAQ catalog exposes exactly the reviewed personal tools", () => {
  const exposed = CSQAQ_TOOLS.map((tool) => tool.name).sort();
  assert.deepEqual(exposed, EXPECTED_CSQAQ_PERSONAL);
  for (const name of CSQAQ_DISABLED_ENTERPRISE_TOOLS) assert.ok(!exposed.includes(name));
  for (const name of CSQAQ_DEPRECATED_TOOLS) assert.ok(!exposed.includes(name));
});

test("tool execution policies match data volatility and side effects", () => {
  const broad = STEAMDT_TOOLS.find((tool) => tool.name === "steamdt_get_broad_index");
  const price = STEAMDT_TOOLS.find((tool) => tool.name === "steamdt_get_price_single");
  const base = STEAMDT_TOOLS.find((tool) => tool.name === "steamdt_get_base_info");
  const bind = CSQAQ_TOOLS.find((tool) => tool.name === "bind_local_ip");
  assert.equal(getToolExecutionPolicy(broad).cacheProfile, "realtime");
  assert.equal(getToolExecutionPolicy(price).cacheProfile, "market");
  assert.equal(getToolExecutionPolicy(base).cacheProfile, "long");
  assert.equal(getToolExecutionPolicy(base, { forceRefresh: true }).cacheProfile, "none");
  assert.equal(getToolExecutionPolicy(bind).cacheProfile, "none");
});
