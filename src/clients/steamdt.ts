import { createRequire } from "module";
import { fileURLToPath } from "url";
import { dirname, join, resolve } from "path";
import type { ToolDefinition } from "../types.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const libPath = process.env.STEAMDT_LIB_PATH
  ? resolve(process.env.STEAMDT_LIB_PATH)
  : join(__dirname, "..", "..", "..", "steamdt-mcp", "src", "lib.js");
const req = createRequire(import.meta.url);

type SteamDtLib = {
  getConfig: () => { apiBase: string; apiKey: string; timeoutMs: number; maxRetries: number; cacheDir: string };
  dispatchTool: (cfg: Record<string, unknown>, cacheDir: string, name: string, args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  loadBaseInfoCache: (dir: string) => { success: boolean; data: SteamDTBaseItem[] } | null;
  ensureCacheDir: (dir: string) => void;
  searchItems: (query: string, cache: { success: boolean; data: SteamDTBaseItem[] }, limit: number) => SteamDTSearchResult;
};

export interface SteamDTBaseItem {
  name: string;
  marketHashName: string;
  platformList?: Record<string, { itemId: string }> | Array<{ name?: string; itemId: string }>;
}

export interface SteamDTSearchResult {
  success: boolean;
  data: SteamDTBaseItem[];
  count: number;
  query: string;
  detectedStyles?: Array<{ category: string; key: string; label: string }>;
  styleHint?: string;
  errorMsg?: string;
}

const lib = req(libPath) as SteamDtLib;
const cfg = lib.getConfig();
const cacheDir = join(__dirname, "..", "..", ".cache");
lib.ensureCacheDir(cacheDir);

let baseInfoCache: { success: boolean; data: SteamDTBaseItem[] } | null = null;

const commonMarketHash = {
  marketHashName: { type: "string", required: true, description: "Steam market_hash_name" },
} as const;

export const STEAMDT_TOOLS: ToolDefinition[] = [
  {
    provider: "steamdt",
    name: "steamdt_get_base_info",
    category: "基础数据",
    summary: "获取 SteamDT 全量 CS2 饰品基础信息。默认优先本地缓存，forceRefresh 仅管理员可用。",
    cache: "default",
    params: { forceRefresh: { type: "boolean", description: "是否强制刷新基础数据缓存", default: false } },
    example: "/steamdt steamdt_get_base_info",
  },
  {
    provider: "steamdt",
    name: "steamdt_search_item_by_name",
    category: "搜索",
    summary: "按中文名或英文名搜索饰品，并自动识别 P1/P2/宝石/档位等特殊款式。",
    cache: "default",
    params: {
      query: { type: "string", required: true, description: "搜索关键词" },
      limit: { type: "number", description: "返回数量", default: 10 },
    },
    example: "/steamdt steamdt_search_item_by_name query=AK-47 limit=5",
  },
  {
    provider: "steamdt",
    name: "steamdt_get_price_single",
    category: "价格",
    summary: "查询单个饰品在各平台的在售/求购价格。",
    cache: "default",
    params: commonMarketHash,
    example: "/steamdt steamdt_get_price_single marketHashName=\"AK-47 | Redline (Field-Tested)\"",
  },
  {
    provider: "steamdt",
    name: "steamdt_get_price_batch",
    category: "价格",
    summary: "批量查询饰品价格。普通用户最多 5 个，管理员最多 100 个。",
    cache: "default",
    highCost: true,
    params: {
      marketHashNames: { type: "array", required: true, description: "market_hash_name 列表，逗号分隔或 JSON 数组" },
    },
    example: "/steamdt steamdt_get_price_batch marketHashNames=\"AK-47 | Redline (Field-Tested),AWP | Asiimov (Field-Tested)\"",
  },
  {
    provider: "steamdt",
    name: "steamdt_get_price_avg7d",
    category: "价格",
    summary: "查询 N 天均价，默认 7 天。",
    cache: "default",
    params: {
      ...commonMarketHash,
      days: { type: "number", description: "回溯天数", default: 7 },
    },
    example: "/steamdt steamdt_get_price_avg7d marketHashName=\"AK-47 | Redline (Field-Tested)\" days=30",
  },
  {
    provider: "steamdt",
    name: "steamdt_get_item_kline",
    category: "走势",
    summary: "查询单个饰品 K 线，支持平台和特殊款式。",
    cache: "default",
    params: {
      ...commonMarketHash,
      type: { type: "number", required: true, description: "K线类型 1/2/3", enum: [1, 2, 3] },
      platform: { type: "string", description: "ALL/BUFF/YOUPIN/C5/STEAM/HALOSKINS" },
      specialStyle: { type: "string", description: "特殊款式，如 p1、ruby、1st、t1" },
    },
    example: "/steamdt steamdt_get_item_kline marketHashName=\"Butterfly Knife | Doppler (Factory New)\" type=1 specialStyle=p2",
  },
  {
    provider: "steamdt",
    name: "steamdt_get_broad_kline",
    category: "大盘",
    summary: "查询 CS2 大盘 K 线。使用 30 秒共享近实时缓存。",
    cache: "none",
    params: { type: { type: "number", required: true, description: "K线类型 1/2/3", enum: [1, 2, 3] } },
    example: "/steamdt steamdt_get_broad_kline type=1",
  },
  {
    provider: "steamdt",
    name: "steamdt_get_broad_index",
    category: "大盘",
    summary: "查询 CS2 大盘最新指数。使用 30 秒共享近实时缓存。",
    cache: "none",
    params: {},
    example: "/steamdt steamdt_get_broad_index",
  },
  {
    provider: "steamdt",
    name: "steamdt_get_wear_by_inspect_url",
    category: "磨损",
    summary: "通过 Steam 检视链接同步查询磨损/贴纸/浮值。无域名环境禁用 notifyUrl。",
    cache: "default",
    noNotifyUrl: true,
    params: { inspectUrl: { type: "string", required: true, description: "steam://rungame/730/... 检视链接" } },
    example: "/wear inspectUrl=steam://rungame/730/...",
  },
  {
    provider: "steamdt",
    name: "steamdt_get_wear_by_asmd",
    category: "磨损",
    summary: "通过 ASMD 参数同步查询磨损。无域名环境禁用 notifyUrl。",
    cache: "default",
    noNotifyUrl: true,
    params: {
      s: { type: "number", description: "ASMD S" },
      m: { type: "number", description: "ASMD M" },
      a: { type: "number", description: "ASMD A" },
      d: { type: "string", description: "ASMD D" },
    },
    example: "/steamdt steamdt_get_wear_by_asmd s=1 m=2 a=3 d=xxx",
  },
  {
    provider: "steamdt",
    name: "steamdt_get_inspect_by_url",
    category: "检视图",
    summary: "通过检视链接生成 2D 检视图。高成本接口，仅管理员可用；无域名环境禁用 notifyUrl。",
    cache: "default",
    adminOnly: true,
    highCost: true,
    noNotifyUrl: true,
    params: { inspectUrl: { type: "string", required: true, description: "steam://rungame/730/... 检视链接" } },
    example: "/inspect inspectUrl=steam://rungame/730/...",
  },
  {
    provider: "steamdt",
    name: "steamdt_get_inspect_by_asmd",
    category: "检视图",
    summary: "通过 ASMD 参数生成 2D 检视图。高成本接口，仅管理员可用；无域名环境禁用 notifyUrl。",
    cache: "default",
    adminOnly: true,
    highCost: true,
    noNotifyUrl: true,
    params: {
      s: { type: "number", description: "ASMD S" },
      m: { type: "number", description: "ASMD M" },
      a: { type: "number", description: "ASMD A" },
      d: { type: "string", description: "ASMD D" },
    },
    example: "/steamdt steamdt_get_inspect_by_asmd s=1 m=2 a=3 d=xxx",
  },
  {
    provider: "steamdt",
    name: "steamdt_special_styles",
    category: "款式",
    summary: "获取特殊款式对照表。",
    cache: "default",
    params: {},
    example: "/steamdt steamdt_special_styles",
  },
];

export async function initCache() {
  baseInfoCache = lib.loadBaseInfoCache(cacheDir);
  if (!baseInfoCache) {
    console.log("[SteamDT] Loading base info cache...");
    const result = await callSteamDtTool("steamdt_get_base_info", {});
    if (result.success && Array.isArray(result.data)) {
      baseInfoCache = result as { success: boolean; data: SteamDTBaseItem[] };
    }
  }
  console.log(`[SteamDT] Base info: ${baseInfoCache?.data.length ?? 0} items`);
}

export function searchItems(query: string, limit = 5): SteamDTSearchResult {
  if (!baseInfoCache) baseInfoCache = lib.loadBaseInfoCache(cacheDir);
  if (!baseInfoCache) return { success: false, data: [], count: 0, query, errorMsg: "SteamDT 基础数据尚未初始化" };
  return lib.searchItems(query, baseInfoCache, limit);
}

export async function callSteamDtTool(name: string, args: Record<string, unknown>) {
  const sanitized = { ...args };
  delete sanitized.notifyUrl;
  return lib.dispatchTool(cfg, cacheDir, name, sanitized);
}

export function getSteamDtTool(name: string) {
  return STEAMDT_TOOLS.find((tool) => tool.name === name);
}

export function getPriceSingle(marketHashName: string) {
  return callSteamDtTool("steamdt_get_price_single", { marketHashName });
}

export function getPriceAvg(marketHashName: string, days = 7) {
  return callSteamDtTool("steamdt_get_price_avg7d", { marketHashName, days });
}

export function getBroadIndex() {
  return callSteamDtTool("steamdt_get_broad_index", {});
}

export function getItemKline(marketHashName: string, type: number, specialStyle?: string) {
  return callSteamDtTool("steamdt_get_item_kline", { marketHashName, type, specialStyle });
}
