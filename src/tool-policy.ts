import type { ToolDefinition } from "./types.js";

export type CacheProfileName = "none" | "realtime" | "market" | "standard" | "reference" | "long";

export type ToolExecutionPolicy = {
  cacheProfile: CacheProfileName;
  ttlMs: number;
  staleMs: number;
  persist: boolean;
  minIntervalMs: number;
  maxWaitMs: number;
};

const PROFILE_VALUES: Record<CacheProfileName, Pick<ToolExecutionPolicy, "ttlMs" | "staleMs" | "persist">> = {
  none: { ttlMs: 0, staleMs: 0, persist: false },
  realtime: { ttlMs: 30_000, staleMs: 90_000, persist: true },
  market: { ttlMs: 2 * 60_000, staleMs: 10 * 60_000, persist: true },
  standard: { ttlMs: 15 * 60_000, staleMs: 60 * 60_000, persist: true },
  reference: { ttlMs: 6 * 60 * 60_000, staleMs: 24 * 60 * 60_000, persist: true },
  long: { ttlMs: 24 * 60 * 60_000, staleMs: 7 * 24 * 60 * 60_000, persist: true },
};

const REALTIME_TOOLS = new Set([
  "steamdt_get_broad_index",
  "steamdt_get_broad_kline",
  "get_homepage_data",
  "get_index_detail",
  "get_index_kline",
]);

const MARKET_TOOLS = new Set([
  "steamdt_get_price_single",
  "steamdt_get_price_batch",
  "steamdt_get_price_avg7d",
  "steamdt_get_item_kline",
  "get_prices_by_hash",
  "get_item_chart",
  "get_exchange_detail",
  "get_monitor_trends",
  "get_task_info",
  "get_task_dynamics",
  "get_task_inventory",
  "get_task_snapshots",
]);

const REFERENCE_TOOLS = new Set([
  "steamdt_special_styles",
  "get_series_detail",
  "get_case_roi_list",
  "get_case_roi_trend",
  "get_collections",
  "get_collection_items",
]);

const LONG_TOOLS = new Set([
  "steamdt_get_base_info",
  "steamdt_get_inspect_by_url",
  "steamdt_get_inspect_by_asmd",
]);

function profileFor(definition: ToolDefinition, args: Record<string, unknown>): CacheProfileName {
  if (definition.name === "bind_local_ip" || definition.name === "steamdt_search_item_by_name") return "none";
  if (definition.name === "steamdt_get_base_info" && args.forceRefresh === true) return "none";
  if (REALTIME_TOOLS.has(definition.name)) return "realtime";
  if (MARKET_TOOLS.has(definition.name)) return "market";
  if (REFERENCE_TOOLS.has(definition.name)) return "reference";
  if (LONG_TOOLS.has(definition.name)) return "long";
  return definition.cache === "none" ? "none" : "standard";
}

function intervalFor(definition: ToolDefinition): number {
  if (definition.name === "steamdt_search_item_by_name") return 0;
  if (definition.name === "steamdt_get_base_info") return 60_000;
  if (definition.name === "steamdt_get_price_batch") return 60_000;
  if (definition.name === "steamdt_get_price_single") return 1_000;
  if (definition.name.includes("kline")) return 500;
  if (definition.provider === "csqaq") return 500;
  return 250;
}

export function getToolExecutionPolicy(definition: ToolDefinition, args: Record<string, unknown> = {}): ToolExecutionPolicy {
  const cacheProfile = profileFor(definition, args);
  return {
    cacheProfile,
    ...PROFILE_VALUES[cacheProfile],
    minIntervalMs: intervalFor(definition),
    maxWaitMs: 10_000,
  };
}

export const CACHE_PROFILES = PROFILE_VALUES;
