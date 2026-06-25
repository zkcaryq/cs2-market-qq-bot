import type { ToolDefinition } from "../types.js";

const API_BASE = "https://api.csqaq.com";

function getToken(): string {
  const token = process.env.CSQAQ_API_TOKEN;
  if (!token) throw new Error("CSQAQ_API_TOKEN 未配置");
  return token;
}

async function apiGet(path: string, params: Record<string, string | number | boolean> = {}): Promise<Record<string, unknown>> {
  const url = new URL(API_BASE + path);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  const res = await fetch(url.toString(), { headers: { ApiToken: getToken() } });
  return parseResponse(res);
}

async function apiPost(path: string, body: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const res = await fetch(API_BASE + path, {
    method: "POST",
    headers: { ApiToken: getToken(), "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return parseResponse(res);
}

async function parseResponse(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  let data: Record<string, unknown>;
  try {
    data = text ? JSON.parse(text) as Record<string, unknown> : {};
  } catch {
    data = { success: false, errorMsg: text.slice(0, 300) };
  }
  if (!res.ok) {
    return { ...data, success: false, errorMsg: data.errorMsg ?? `HTTP ${res.status}`, _httpStatus: res.status };
  }
  return data;
}

const pageParams = {
  page_index: { type: "number", description: "页码", default: 1 },
  page_size: { type: "number", description: "每页数量", default: 20 },
} as const;

export const CSQAQ_DISABLED_ENTERPRISE_TOOLS = [
  "get_all_item_ids",
  "get_all_item_prices",
  "get_all_item_ranks",
  "get_all_item_popularity",
  "get_item_templates",
  "get_item_kline_enterprise",
  "get_case_stats",
  "get_case_open_history",
  "get_monitor_task_list",
  "get_series_list",
] as const;

export const CSQAQ_DEPRECATED_TOOLS = ["get_trade_list", "get_trade_detail"] as const;

export const CSQAQ_TOOLS: ToolDefinition[] = [
  {
    provider: "csqaq",
    name: "bind_local_ip",
    category: "系统",
    summary: "绑定当前请求来源 IP。敏感操作，仅管理员可用。",
    cache: "none",
    adminOnly: true,
    params: {},
    example: "/csqaq bind_local_ip",
  },
  {
    provider: "csqaq",
    name: "get_homepage_data",
    category: "指数",
    summary: "获取首页综合数据。使用 30 秒共享近实时缓存。",
    cache: "none",
    params: { type: { type: "string", required: true, description: "init/hours/kline/lease", enum: ["init", "hours", "kline", "lease"] } },
    example: "/csqaq get_homepage_data type=init",
  },
  {
    provider: "csqaq",
    name: "get_index_detail",
    category: "指数",
    summary: "获取指数详情。使用 30 秒共享近实时缓存。",
    cache: "none",
    params: {
      id: { type: "string", description: "子指数 ID" },
      type: { type: "string", description: "daily/hours", enum: ["daily", "hours"] },
    },
    example: "/csqaq get_index_detail type=daily",
  },
  {
    provider: "csqaq",
    name: "get_index_kline",
    category: "指数",
    summary: "获取指数 K 线。使用 30 秒共享近实时缓存。",
    cache: "none",
    params: {
      id: { type: "string", description: "子指数 ID" },
      type: { type: "string", description: "1hour/4hour/1day/7day", enum: ["1hour", "4hour", "1day", "7day"] },
    },
    example: "/csqaq get_index_kline type=1day",
  },
  {
    provider: "csqaq",
    name: "search_items",
    category: "饰品",
    summary: "分页搜索饰品 good_id、中文名、market_hash_name。",
    cache: "default",
    params: { ...pageParams, search: { type: "string", description: "搜索关键词" } },
    example: "/csqaq search_items page_index=1 page_size=5 search=红线",
  },
  {
    provider: "csqaq",
    name: "suggest_items",
    category: "饰品",
    summary: "饰品名称联想。",
    cache: "default",
    params: { text: { type: "string", description: "关键词" } },
    example: "/csqaq suggest_items text=ak",
  },
  {
    provider: "csqaq",
    name: "get_item_list",
    category: "饰品",
    summary: "分页获取饰品列表，支持 search/filter。",
    cache: "default",
    params: { ...pageParams, search: { type: "string", description: "搜索关键词" }, filter: { type: "json", description: "筛选 JSON 对象" } },
    example: "/csqaq get_item_list page_index=1 page_size=10 search=AK",
  },
  {
    provider: "csqaq",
    name: "get_rank_list",
    category: "排行",
    summary: "获取饰品排行榜。",
    cache: "default",
    params: {
      ...pageParams,
      filter: { type: "json", description: "筛选/排序 JSON 对象", default: {} },
      search: { type: "string", description: "搜索关键词" },
      show_recently_price: { type: "boolean", description: "是否返回近 30 天走势", default: false },
    },
    example: "/csqaq get_rank_list page_index=1 page_size=10 filter={}",
  },
  {
    provider: "csqaq",
    name: "get_item_detail",
    category: "饰品",
    summary: "获取单件饰品完整详情。",
    cache: "default",
    params: { id: { type: "number", required: true, description: "good_id" } },
    example: "/csqaq get_item_detail id=123",
  },
  {
    provider: "csqaq",
    name: "get_item_statistic",
    category: "饰品",
    summary: "获取单件饰品近 180 天存世量走势。",
    cache: "default",
    params: { id: { type: "number", required: true, description: "good_id" } },
    example: "/csqaq get_item_statistic id=123",
  },
  {
    provider: "csqaq",
    name: "get_prices_by_hash",
    category: "价格",
    summary: "批量通过 market_hash_name 查询 BUFF/YYYP/Steam 价格。普通用户最多 5 个。",
    cache: "default",
    highCost: true,
    params: { marketHashNameList: { type: "array", required: true, description: "market_hash_name 列表" } },
    example: "/csqaq get_prices_by_hash marketHashNameList=\"AK-47 | Redline (Field-Tested)\"",
  },
  {
    provider: "csqaq",
    name: "get_item_chart",
    category: "走势",
    summary: "获取单件饰品历史图表数据。",
    cache: "default",
    params: {
      good_id: { type: "number", required: true, description: "good_id" },
      key: { type: "string", required: true, description: "sell_price/buy_price/sell_num/buy_num 等" },
      platform: { type: "number", required: true, description: "1=BUFF, 2=YYYP, 3=Steam", enum: [1, 2, 3] },
      period: { type: "number", required: true, description: "7/15/30/90/180/365/1095", enum: [7, 15, 30, 90, 180, 365, 1095] },
      style: { type: "string", description: "普通填 all_style，多普勒填 P1/P2 等", default: "all_style" },
    },
    example: "/csqaq get_item_chart good_id=123 key=sell_price platform=1 period=30 style=all_style",
  },
  {
    provider: "csqaq",
    name: "get_series_detail",
    category: "系列",
    summary: "获取单个热门系列下所有饰品详情。",
    cache: "default",
    params: { series_id: { type: "number", required: true, description: "series_id" } },
    example: "/csqaq get_series_detail series_id=1",
  },
  {
    provider: "csqaq",
    name: "get_exchange_detail",
    category: "挂刀",
    summary: "获取挂刀行情数据。",
    cache: "default",
    params: {
      page_index: { type: "number", required: true, description: "页码", default: 1 },
      res: { type: "number", required: true, description: "0=正向, 1=反向", enum: [0, 1] },
      platforms: { type: "string", required: true, description: "BUFF-YYYP/BUFF/YYYP", enum: ["BUFF-YYYP", "BUFF", "YYYP"] },
      sort_by: { type: "number", required: true, description: "0=在售价优先, 1=求购价优先", enum: [0, 1] },
      min_price: { type: "number", description: "最低价" },
      max_price: { type: "number", description: "最高价" },
      text: { type: "string", description: "搜索关键词" },
      turnover: { type: "number", description: "Steam 日成交量阈值" },
      buy: { type: "number", description: "0=在售价买入, 1=求购价买入", enum: [0, 1] },
    },
    example: "/exchange res=0 platforms=BUFF sort_by=0 min_price=100 max_price=500",
  },
  {
    provider: "csqaq",
    name: "get_monitor_trends",
    category: "库存",
    summary: "获取全站库存监控最新动态。",
    cache: "default",
    params: { ...pageParams, search: { type: "string", description: "good_id，可选" } },
    example: "/csqaq get_monitor_trends page_index=1 page_size=10",
  },
  {
    provider: "csqaq",
    name: "get_item_holders",
    category: "库存",
    summary: "获取指定饰品的持有量排行榜。",
    cache: "default",
    params: { good_id: { type: "number", required: true, description: "good_id" } },
    example: "/csqaq get_item_holders good_id=123",
  },
  {
    provider: "csqaq",
    name: "get_task_info",
    category: "库存",
    summary: "获取单个库存监控任务的用户信息。",
    cache: "default",
    params: { task_id: { type: "number", required: true, description: "任务 ID" } },
    example: "/csqaq get_task_info task_id=123",
  },
  {
    provider: "csqaq",
    name: "get_task_dynamics",
    category: "库存",
    summary: "获取单个监控用户的库存动态记录。",
    cache: "default",
    params: {
      task_id: { type: "number", required: true, description: "任务 ID" },
      page_index: { type: "number", description: "页码", default: 1 },
      page_size: { type: "number", description: "每页数量，最大 50", default: 50 },
      type: { type: "string", description: "ALL/CD_RECOVER/SALE/MOVE", enum: ["ALL", "CD_RECOVER", "SALE", "MOVE"], default: "ALL" },
      search: { type: "string", description: "搜索关键词" },
    },
    example: "/csqaq get_task_dynamics task_id=123 page_index=1 page_size=20 type=ALL",
  },
  {
    provider: "csqaq",
    name: "get_task_inventory",
    category: "库存",
    summary: "获取单个监控用户的库存列表，可传 snapshot_id。",
    cache: "default",
    params: { ...pageParams, task_id: { type: "number", description: "任务 ID" }, snapshot_id: { type: "number", description: "快照 ID" } },
    example: "/inventory task_id=123 page_size=20",
  },
  {
    provider: "csqaq",
    name: "get_task_snapshots",
    category: "库存",
    summary: "获取单个监控用户的库存快照列表。",
    cache: "default",
    params: { ...pageParams, task_id: { type: "number", description: "任务 ID" } },
    example: "/csqaq get_task_snapshots task_id=123 page_index=1 page_size=20",
  },
  {
    provider: "csqaq",
    name: "get_case_roi_list",
    category: "箱子",
    summary: "获取所有武器箱开箱 ROI 列表。",
    cache: "default",
    params: {},
    example: "/case",
  },
  {
    provider: "csqaq",
    name: "get_case_roi_trend",
    category: "箱子",
    summary: "获取单个武器箱 ROI 历史走势。",
    cache: "default",
    params: { id: { type: "string", required: true, description: "箱子 ID" } },
    example: "/csqaq get_case_roi_trend id=case_id",
  },
  {
    provider: "csqaq",
    name: "get_collections",
    category: "收藏品",
    summary: "获取所有武器箱和收藏品列表。",
    cache: "default",
    params: {},
    example: "/collections",
  },
  {
    provider: "csqaq",
    name: "get_collection_items",
    category: "收藏品",
    summary: "获取单个收藏品/武器箱包含物列表。",
    cache: "default",
    params: { id: { type: "number", required: true, description: "收藏品 ID" } },
    example: "/csqaq get_collection_items id=1",
  },
];

export function getCsqaqTool(name: string) {
  return CSQAQ_TOOLS.find((tool) => tool.name === name);
}

export function isDisabledEnterpriseTool(name: string) {
  return (CSQAQ_DISABLED_ENTERPRISE_TOOLS as readonly string[]).includes(name);
}

export function isDeprecatedCsqaqTool(name: string) {
  return (CSQAQ_DEPRECATED_TOOLS as readonly string[]).includes(name);
}

export async function callCsqaqTool(name: string, a: Record<string, unknown>) {
  switch (name) {
    case "bind_local_ip":
      return apiPost("/api/v1/sys/bind_local_ip");
    case "get_homepage_data":
      return apiGet("/api/v1/current_data", { type: String(a.type ?? "init") });
    case "get_index_detail":
      return apiGet("/api/v1/sub_data", pickStringParams(a, ["id", "type"]));
    case "get_index_kline":
      return apiGet("/api/v1/sub/kline", pickStringParams(a, ["id", "type"]));
    case "search_items":
      return apiPost("/api/v1/info/get_good_id", { page_index: a.page_index ?? 1, page_size: a.page_size ?? 20, ...(a.search != null ? { search: a.search } : {}) });
    case "suggest_items":
      return apiGet("/api/v1/search/suggest", a.text != null ? { text: String(a.text) } : {});
    case "get_item_list":
      return apiPost("/api/v1/info/get_page_list", { page_index: a.page_index ?? 1, page_size: a.page_size ?? 18, ...(a.search != null ? { search: a.search } : {}), ...(a.filter != null ? { filter: a.filter } : {}) });
    case "get_rank_list":
      return apiPost("/api/v1/info/get_rank_list", { page_index: a.page_index ?? 1, page_size: a.page_size ?? 15, filter: a.filter ?? {}, ...(a.search != null ? { search: a.search } : {}), ...(a.show_recently_price != null ? { show_recently_price: a.show_recently_price } : {}) });
    case "get_item_detail":
      return apiGet("/api/v1/info/good", { id: Number(a.id) });
    case "get_item_statistic":
      return apiGet("/api/v1/info/good/statistic", { id: Number(a.id) });
    case "get_prices_by_hash":
      return apiPost("/api/v1/goods/getPriceByMarketHashName", { marketHashNameList: a.marketHashNameList });
    case "get_item_chart":
      return apiPost("/api/v1/info/chart", { good_id: Number(a.good_id), key: String(a.key), platform: Number(a.platform), period: Number(a.period), style: a.style ?? "all_style" });
    case "get_series_detail":
      return apiGet("/api/v1/info/get_series_detail", { series_id: Number(a.series_id) });
    case "get_exchange_detail":
      return apiPost("/api/v1/info/exchange_detail", {
        page_index: a.page_index ?? 1,
        res: Number(a.res),
        platforms: String(a.platforms),
        sort_by: Number(a.sort_by),
        ...(a.min_price != null ? { min_price: a.min_price } : {}),
        ...(a.max_price != null ? { max_price: a.max_price } : {}),
        ...(a.text != null ? { text: a.text } : {}),
        ...(a.turnover != null ? { turnover: a.turnover } : {}),
        ...(a.buy != null ? { buy: a.buy } : {}),
      });
    case "get_monitor_trends":
      return apiPost("/api/v1/monitor/get_task_trends", { page_index: a.page_index ?? 1, page_size: a.page_size ?? 100, ...(a.search != null ? { search: a.search } : {}) });
    case "get_item_holders":
      return apiPost("/api/v1/monitor/rank", { good_id: Number(a.good_id) });
    case "get_task_info":
      return apiPost("/api/v1/task/get_task_info", { task_id: Number(a.task_id) });
    case "get_task_dynamics":
      return apiPost("/api/v1/task/get_task_business", { task_id: Number(a.task_id), page_index: a.page_index ?? 1, page_size: a.page_size ?? 50, type: a.type ?? "ALL", ...(a.search != null ? { search: a.search } : {}) });
    case "get_task_inventory":
      return apiPost("/api/v1/task/get_task_all", { page_index: a.page_index ?? 1, page_size: a.page_size ?? 100, ...(a.task_id != null ? { task_id: a.task_id } : {}), ...(a.snapshot_id != null ? { snapshot_id: a.snapshot_id } : {}) });
    case "get_task_snapshots":
      return apiPost("/api/v1/task/get_task_recent", { page_index: a.page_index ?? 1, page_size: a.page_size ?? 100, ...(a.task_id != null ? { task_id: a.task_id } : {}) });
    case "get_case_roi_list":
      return apiPost("/api/v1/info/roi");
    case "get_case_roi_trend":
      return apiGet("/api/v1/info/roi_detail", { id: String(a.id) });
    case "get_collections":
      return apiPost("/api/v1/info/container_data_info");
    case "get_collection_items":
      return apiGet("/api/v1/info/good/container_detail", { id: Number(a.id) });
    default:
      throw new Error(`未知或未开放的 CSQAQ 工具: ${name}`);
  }
}

function pickStringParams(source: Record<string, unknown>, keys: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of keys) {
    if (source[key] != null) result[key] = String(source[key]);
  }
  return result;
}

export const searchItems = (query: string, pageIndex = 1, pageSize = 5) =>
  callCsqaqTool("search_items", { page_index: pageIndex, page_size: pageSize, search: query });
export const getItemDetail = (id: number) => callCsqaqTool("get_item_detail", { id });
export const getItemStatistic = (id: number) => callCsqaqTool("get_item_statistic", { id });
export const getCaseRoiList = () => callCsqaqTool("get_case_roi_list", {});
export const getMonitorTrends = (pageIndex = 1, pageSize = 5, search?: string) =>
  callCsqaqTool("get_monitor_trends", { page_index: pageIndex, page_size: pageSize, ...(search ? { search } : {}) });
