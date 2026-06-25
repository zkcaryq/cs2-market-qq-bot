import type { CommandContext, QQMessageResponse, ToolDefinition } from "../types.js";
import type { NaturalIntent } from "../intent.js";
import { parseKeyValueArgs, firstToken, usageForTool, validateToolArgs } from "../args.js";
import { escapeMarkdown, formatCacheLabel, formatMoney, formatPercent, summarizeUnknown, truncate } from "../format.js";
import { splitSearchTerms } from "../intent.js";
import { buildMarketAnalysisBundle } from "../analysis.js";
import type { MarketAnalysisBundle } from "../analysis.js";
import { executeTool } from "../tool-executor.js";
import type { ToolExecutionEnvelope } from "../tool-executor.js";
import {
  STEAMDT_TOOLS,
  getSteamDtTool,
  searchItems as steamSearch,
} from "../clients/steamdt.js";
import type { SteamDTBaseItem } from "../clients/steamdt.js";
import {
  CSQAQ_DISABLED_ENTERPRISE_TOOLS,
  CSQAQ_TOOLS,
  getCsqaqTool,
  isDeprecatedCsqaqTool,
  isDisabledEnterpriseTool,
} from "../clients/csqaq.js";

type ToolEnvelope = ToolExecutionEnvelope;

function isAdmin(ctx: CommandContext): boolean {
  const admins = [
    ...(process.env.ADMIN_OPENID ? process.env.ADMIN_OPENID.split(",") : []),
    ...(process.env.ADMIN_OPENIDS ? process.env.ADMIN_OPENIDS.split(",") : []),
  ].map((id) => id.trim()).filter(Boolean);
  return admins.includes(ctx.userId);
}

function md(content: string): QQMessageResponse {
  const body = truncate(content);
  return { content: body, msg_type: 2, markdown: { content: body } };
}

function text(content: string): QQMessageResponse {
  return { content, msg_type: 0 };
}

function successOf(result: Record<string, unknown>): boolean {
  return result.success !== false && result.errorCode !== -99;
}

function resultData(result: Record<string, unknown>): unknown {
  return result.data ?? result;
}

async function callToolWithPolicy(ctx: CommandContext, definition: ToolDefinition, args: Record<string, unknown>): Promise<ToolEnvelope> {
  validateToolArgs(definition, args);
  if (definition.adminOnly && !isAdmin(ctx)) throw new Error("该功能仅管理员可用。");
  if (definition.name === "steamdt_get_base_info" && args.forceRefresh === true && !isAdmin(ctx)) {
    throw new Error("forceRefresh 会消耗每日基础数据额度，仅管理员可用。");
  }
  if (!isAdmin(ctx) && definition.highCost) {
    const batch = args.marketHashNames ?? args.marketHashNameList;
    if (Array.isArray(batch) && batch.length > 5) {
      throw new Error("批量查询普通用户最多 5 个饰品；更多请联系管理员。");
    }
    if (definition.adminOnly) throw new Error("该高成本功能仅管理员可用。");
  }

  return executeTool(definition, args);
}

function renderToolResult(definition: ToolDefinition, envelope: ToolEnvelope): QQMessageResponse {
  const label = formatCacheLabel(envelope.cached, envelope.createdAt, envelope.ttlMs, envelope.stale, envelope.cacheProfile);
  const data = envelope.data;
  const status = successOf(data) ? "" : `\n> 查询失败: ${escapeMarkdown(data.errorMsg ?? data.message ?? "未知错误")}\n`;
  const body = renderKnownTool(definition.name, data) ?? summarizeUnknown(resultData(data));
  return md(`## ${definition.name}\n\n> ${label}${status}\n${body}`);
}

function renderKnownTool(name: string, result: Record<string, unknown>): string | null {
  const data = resultData(result);
  if (name.includes("search") && Array.isArray((data as Record<string, unknown>).data)) {
    return renderSearchList((data as Record<string, unknown>).data as unknown[]);
  }
  if (name.includes("price_single") || name === "get_prices_by_hash") return renderPriceLike(data);
  if (name.includes("broad_index") || name === "get_homepage_data") return renderIndexLike(data);
  if (name.includes("kline") || name.includes("chart")) return renderKlineLike(data);
  if (name === "get_case_roi_list") return renderCaseRoi(data);
  if (name.includes("collection") || name.includes("inventory") || name.includes("trend") || name.includes("rank")) {
    return summarizeUnknown(data, 10);
  }
  return null;
}

function renderSearchList(data: unknown[]): string {
  if (data.length === 0) return "未找到结果。";
  return data.slice(0, 10).map((item, i) => {
    const obj = item as Record<string, unknown>;
    return `${i + 1}. **${escapeMarkdown(obj.name ?? obj.marketHashName ?? obj.market_hash_name)}**\n   \`${escapeMarkdown(obj.marketHashName ?? obj.market_hash_name ?? obj.good_id ?? obj.id)}\``;
  }).join("\n");
}

function renderPriceLike(data: unknown): string {
  const list = Array.isArray(data) ? data : Array.isArray((data as Record<string, unknown>)?.data) ? (data as Record<string, unknown>).data as unknown[] : null;
  if (list) {
    const rows = list.slice(0, 12).map((item) => {
      const obj = item as Record<string, unknown>;
      return `| ${escapeMarkdown(obj.platform ?? obj.name ?? obj.market_hash_name ?? "-")} | ${formatMoney(obj.sellPrice ?? obj.sell_price ?? obj.price)} | ${formatMoney(obj.biddingPrice ?? obj.buyPrice ?? obj.buy_price)} | ${escapeMarkdown(obj.sellCount ?? obj.sell_num ?? obj.count ?? "-")} |`;
    });
    return ["| 平台/饰品 | 在售 | 求购 | 数量 |", "|---|---:|---:|---:|", ...rows].join("\n");
  }
  return summarizeUnknown(data);
}

function renderIndexLike(data: unknown): string {
  const obj = (data as Record<string, unknown>).data as Record<string, unknown> ?? data as Record<string, unknown>;
  const current = obj.broadMarketIndex ?? obj.current ?? obj.index ?? obj.value ?? "-";
  const diff = obj.diffYesterday ?? obj.change ?? "-";
  const ratio = obj.diffYesterdayRatio ?? obj.changePercent;
  const lines = [`- 当前: **${escapeMarkdown(current)}**`, `- 涨跌: ${escapeMarkdown(diff)}`];
  if (ratio != null) lines.push(`- 涨跌幅: ${formatPercent(ratio)}`);
  return lines.join("\n");
}

function renderKlineLike(data: unknown): string {
  const obj = (data as Record<string, unknown>).data as Record<string, unknown> ?? data as Record<string, unknown>;
  const rows = (obj.klineList ?? obj.dataList ?? obj.list ?? obj) as unknown;
  if (Array.isArray(rows)) {
    const latest = rows.slice(-6);
    return latest.map((row) => {
      if (Array.isArray(row)) return `- ${escapeMarkdown(row[0])}: 开 ${row[1]} 高 ${row[2]} 低 ${row[3]} 收 ${row[4]}`;
      const r = row as Record<string, unknown>;
      return `- ${escapeMarkdown(r.time ?? r.date ?? "-")}: 开 ${r.open ?? "-"} 高 ${r.high ?? "-"} 低 ${r.low ?? "-"} 收 ${r.close ?? "-"}`;
    }).join("\n");
  }
  return summarizeUnknown(data);
}

function renderCaseRoi(data: unknown): string {
  const list = Array.isArray((data as Record<string, unknown>).data) ? (data as Record<string, unknown>).data as unknown[] : Array.isArray(data) ? data : [];
  if (list.length === 0) return summarizeUnknown(data);
  const rows = list
    .slice()
    .sort((a, b) => Number((b as Record<string, unknown>).roi ?? 0) - Number((a as Record<string, unknown>).roi ?? 0))
    .slice(0, 10)
    .map((item, i) => {
      const obj = item as Record<string, unknown>;
      return `| ${i + 1} | ${escapeMarkdown(obj.name)} | ${formatMoney(obj.price)} | ${formatPercent(Number(obj.roi ?? 0) * 100)} | ${formatMoney(obj.expectProfit)} |`;
    });
  return ["| # | 箱子 | 价格 | ROI | 期望收益 |", "|---:|---|---:|---:|---:|", ...rows].join("\n");
}

function normalizeLookupText(value: unknown): string {
  return String(value ?? "").toLowerCase().replace(/[^a-z0-9\u3400-\u9fff]/g, "");
}

function dedupeItems(items: SteamDTBaseItem[]): SteamDTBaseItem[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.marketHashName)) return false;
    seen.add(item.marketHashName);
    return true;
  });
}

function resolveNaturalItems(query: string): { items: SteamDTBaseItem[]; fallback: boolean; unavailable: boolean } {
  const primary = steamSearch(query, 6);
  if (!primary.success) return { items: [], fallback: false, unavailable: true };
  if (primary.data.length > 0) return { items: dedupeItems(primary.data), fallback: false, unavailable: false };

  const fallback: SteamDTBaseItem[] = [];
  for (const term of splitSearchTerms(query)) {
    if (normalizeLookupText(term) === normalizeLookupText(query)) continue;
    const result = steamSearch(term, 8);
    if (!result.success) continue;
    fallback.push(...result.data);
    if (dedupeItems(fallback).length >= 5) break;
  }
  return { items: dedupeItems(fallback).slice(0, 5), fallback: true, unavailable: false };
}

function selectResolvedItem(query: string, items: SteamDTBaseItem[]): SteamDTBaseItem | null {
  const normalizedQuery = normalizeLookupText(query);
  const exact = items.find((item) => (
    normalizeLookupText(item.name) === normalizedQuery
    || normalizeLookupText(item.marketHashName) === normalizedQuery
  ));
  return exact ?? (items.length === 1 ? items[0]! : null);
}

async function renderResolvedItemPrice(ctx: CommandContext, item: SteamDTBaseItem): Promise<QQMessageResponse> {
  const priceTool = getSteamDtTool("steamdt_get_price_single")!;
  const avgTool = getSteamDtTool("steamdt_get_price_avg7d")!;
  const [price, avg] = await Promise.all([
    callToolWithPolicy(ctx, priceTool, { marketHashName: item.marketHashName }),
    callToolWithPolicy(ctx, avgTool, { marketHashName: item.marketHashName, days: 7 }),
  ]);
  const priceBody = renderPriceLike(resultData(price.data));
  const avgData = resultData(avg.data) as Record<string, unknown>;
  const avgPrice = avgData.avgPrice ?? avgData.avgPrice7d;
  const avgLine = avgPrice != null ? `\n\n**7 日均价:** ${formatMoney(avgPrice)}` : "";
  return md(`## ${escapeMarkdown(item.name)}\n\`${escapeMarkdown(item.marketHashName)}\`\n\n> ${formatCacheLabel(price.cached, price.createdAt, price.ttlMs, price.stale, price.cacheProfile)}\n\n${priceBody}${avgLine}`);
}

async function handleNaturalItemQuery(ctx: CommandContext, query: string): Promise<QQMessageResponse> {
  const resolved = resolveNaturalItems(query);
  if (resolved.unavailable) {
    return text("饰品基础数据暂时不可用，请稍后再试。管理员可检查 SteamDT 基础缓存是否初始化成功。");
  }
  if (resolved.items.length === 0) {
    return md(`## 没有找到饰品\n\n未找到与 **${escapeMarkdown(query)}** 匹配的结果。\n\n可以尝试：\n- \`大盘\`\n- \`AK-47 红线 久经沙场\`\n- \`M4A1消音版 次时代 略有磨损\``);
  }

  const selected = selectResolvedItem(query, resolved.items);
  if (selected) return renderResolvedItemPrice(ctx, selected);

  const reason = resolved.fallback
    ? `没有直接匹配 **${escapeMarkdown(query)}**，按关键词找到这些可能结果：`
    : `**${escapeMarkdown(query)}** 对应多个饰品或磨损：`;
  return md(`## 请选择具体饰品\n\n${reason}\n\n${renderSearchList(resolved.items.slice(0, 5))}\n\n> 请补充完整名称和磨损，例如：\`M4A1消音版 次时代 久经沙场\``);
}

function bundleFreshness(bundle: MarketAnalysisBundle): string {
  const points = [
    bundle.steamdt.price,
    bundle.steamdt.average7d,
    bundle.steamdt.itemKline,
    bundle.steamdt.broadIndex,
    bundle.csqaq.search,
    bundle.csqaq.detail,
    bundle.csqaq.statistic,
  ].filter(Boolean) as Array<{ cached: boolean; stale: boolean }>;
  const cached = points.filter((item) => item.cached).length;
  const stale = points.filter((item) => item.stale).length;
  return `${points.length} 项数据，${cached} 项缓存${stale ? `，${stale} 项后台刷新中` : ""}`;
}

export async function handleSnapshot(ctx: CommandContext): Promise<QQMessageResponse> {
  if (!ctx.args.trim()) return text("用法: /snapshot <完整饰品名> 或 /分析数据 <完整饰品名>");
  const resolved = resolveNaturalItems(ctx.args);
  if (resolved.unavailable) return text("饰品基础数据暂时不可用，请稍后再试。");
  const item = selectResolvedItem(ctx.args, resolved.items);
  if (!item) {
    const candidates = resolved.items.length ? renderSearchList(resolved.items.slice(0, 5)) : "未找到候选。";
    return md(`## 无法生成分析数据包\n\n请先确定具体饰品和磨损：\n\n${candidates}`);
  }

  const bundle = await buildMarketAnalysisBundle(item);
  const avgData = resultData(bundle.steamdt.average7d.data) as Record<string, unknown>;
  const avgPrice = avgData.avgPrice ?? avgData.avgPrice7d;
  const csqaqSummary = bundle.csqaq.statistic
    ? summarizeUnknown(resultData(bundle.csqaq.statistic.data), 6)
    : "CSQAQ 未匹配到统计数据";
  return md(`## ${escapeMarkdown(item.name)} 分析数据包\n\n`+
    `> ${bundleFreshness(bundle)}\n\n`+
    `**SteamDT 跨平台价格**\n\n${renderPriceLike(resultData(bundle.steamdt.price.data))}\n\n`+
    `**7 日均价:** ${formatMoney(avgPrice)}\n\n`+
    `**近期 K 线**\n${renderKlineLike(bundle.steamdt.itemKline.data)}\n\n`+
    `**市场大盘**\n${renderIndexLike(bundle.steamdt.broadIndex.data)}\n\n`+
    `**CSQAQ 统计**\n${csqaqSummary}\n\n`+
    `> 以上是结构化事实数据，不包含未来价格预测；智能体可基于该数据继续分析。`);
}

export async function handleHelp(): Promise<QQMessageResponse> {
  const h = `## CS2 查询机器人说明

**群里直接 @ 我说关键词，简单功能走脚本直出**
- \`大盘\` / \`今日行情\` / \`现在大盘怎么样\`：实时大盘
- \`AK-47 红线 久经沙场\`：查跨平台价格和 7 日均价
- \`M4A1消音版 次时代\`：模糊搜索；结果不唯一时列候选
- \`K线 M4A1次时代久经沙场\`：查饰品 K 线
- \`详情 红线\` / \`存世量 巨龙传说\`：查 CSQAQ 详情或存世量
- \`箱子收益\` / \`收藏品\` / \`库存趋势\` / \`搬砖机会\`：进入对应数据功能
- \`帮助\`：查看本菜单

**复杂分析才交给智能体/LLM**
- \`分析数据 <完整饰品名>\`
- \`帮我分析 <完整饰品名>\`
- \`<完整饰品名> 后续走势怎么样\`

机器人会先整理价格、7 日均价、K 线、大盘和 CSQAQ 统计数据包；不会在脚本层直接编造未来涨跌结论。

**高级/调试入口，普通群友不用记**
- \`/search <关键词>\` / \`/price <饰品名>\` / \`/index\` / \`/kline <饰品名>\`
- \`/detail <关键词>\` / \`/supply <关键词>\` / \`/case\` / \`/collections\` / \`/trend\`
- \`/snapshot <完整饰品名>\`

**SteamDT 原始工具**
- \`/wear inspectUrl=steam://...\` 同步查磨损
- \`/inspect inspectUrl=steam://...\` 生成检视图，仅管理员
- \`/steamdt <tool> key=value ...\`
- \`/steamdt help <tool>\`

**CSQAQ 原始工具**
- \`/csqaq <tool> key=value ...\`
- \`/csqaq help <tool>\`

> 查询按数据类型缓存 30 秒到 24 小时，并显示数据年龄。没有公网域名，所以不支持 \`notifyUrl\` 异步回调。企业专属 CSQAQ 功能已隐藏。`;
  return md(h);
}

async function handleRawProvider(ctx: CommandContext, provider: "steamdt" | "csqaq"): Promise<QQMessageResponse> {
  const { token, rest } = firstToken(ctx.args);
  if (!token) return listTools(provider);
  if (token === "help") {
    const toolName = firstToken(rest).token;
    if (!toolName) return listTools(provider);
    const tool = provider === "steamdt" ? getSteamDtTool(toolName) : getCsqaqTool(toolName);
    if (!tool) return text(`没有开放这个工具: ${toolName}`);
    return md(usageForTool(tool));
  }
  if (provider === "csqaq" && isDisabledEnterpriseTool(token)) {
    return text(`该 CSQAQ 企业功能已在个人版机器人中隐藏: ${token}`);
  }
  if (provider === "csqaq" && isDeprecatedCsqaqTool(token)) {
    return text(`该 CSQAQ 工具已从当前 MCP 下线: ${token}`);
  }
  const tool = provider === "steamdt" ? getSteamDtTool(token) : getCsqaqTool(token);
  if (!tool) return text(`未知工具: ${token}\n发送 /${provider} 查看开放工具列表。`);
  try {
    const args = parseKeyValueArgs(rest, tool);
    const envelope = await callToolWithPolicy(ctx, tool, args);
    return renderToolResult(tool, envelope);
  } catch (err) {
    return md(`## ${tool.name}\n\n${err instanceof Error ? err.message : String(err)}\n\n${usageForTool(tool)}`);
  }
}

function listTools(provider: "steamdt" | "csqaq"): QQMessageResponse {
  const tools = provider === "steamdt" ? STEAMDT_TOOLS : CSQAQ_TOOLS;
  const byCategory = new Map<string, ToolDefinition[]>();
  for (const tool of tools) {
    const arr = byCategory.get(tool.category) ?? [];
    arr.push(tool);
    byCategory.set(tool.category, arr);
  }
  const lines = [`## ${provider.toUpperCase()} 开放工具`, ""];
  for (const [category, items] of byCategory) {
    lines.push(`**${category}**`);
    for (const item of items) lines.push(`- \`${item.name}\` - ${item.summary}`);
    lines.push("");
  }
  if (provider === "csqaq") {
    lines.push(`> 已隐藏企业功能: ${CSQAQ_DISABLED_ENTERPRISE_TOOLS.join(", ")}`);
  }
  lines.push(`> 查看参数: /${provider} help <tool>`);
  return md(lines.join("\n"));
}

export async function handleSearch(ctx: CommandContext): Promise<QQMessageResponse> {
  if (!ctx.args) return text("用法: /search <关键词>");
  const result = steamSearch(ctx.args, 8);
  const body = renderSearchList(result.data);
  const hint = result.styleHint ? `\n> ${result.styleHint}` : "";
  return md(`## 搜索: ${escapeMarkdown(ctx.args)}\n\n> 本地基础数据搜索，不请求上游 API${hint}\n\n${body}`);
}

export async function handlePrice(ctx: CommandContext): Promise<QQMessageResponse> {
  if (!ctx.args) return text("用法: /price <饰品名>");
  return handleNaturalItemQuery(ctx, ctx.args);
}

export async function handleIndex(ctx: CommandContext): Promise<QQMessageResponse> {
  const tool = getSteamDtTool("steamdt_get_broad_index")!;
  const result = await callToolWithPolicy(ctx, tool, {});
  return md(`## CS2 近实时大盘\n\n> ${formatCacheLabel(result.cached, result.createdAt, result.ttlMs, result.stale, result.cacheProfile)}\n\n${renderIndexLike(result.data)}`);
}

export async function handleKline(ctx: CommandContext): Promise<QQMessageResponse> {
  if (!ctx.args) return text("用法: /kline <饰品名>");
  const search = steamSearch(ctx.args, 1);
  if (!search.success || search.data.length === 0) return text(`未找到饰品: ${ctx.args}`);
  const item = search.data[0]!;
  const specialStyle = search.detectedStyles?.[0]?.key;
  const tool = getSteamDtTool("steamdt_get_item_kline")!;
  const result = await callToolWithPolicy(ctx, tool, { marketHashName: item.marketHashName, type: 1, ...(specialStyle ? { specialStyle } : {}) });
  return md(`## ${escapeMarkdown(item.name)} K线\n\`${escapeMarkdown(item.marketHashName)}\`\n\n> ${formatCacheLabel(result.cached, result.createdAt, result.ttlMs, result.stale, result.cacheProfile)}\n\n${renderKlineLike(result.data)}`);
}

export async function handleCase(ctx: CommandContext): Promise<QQMessageResponse> {
  const tool = getCsqaqTool("get_case_roi_list")!;
  const envelope = await callToolWithPolicy(ctx, tool, {});
  return renderToolResult(tool, envelope);
}

export async function handleSupply(ctx: CommandContext): Promise<QQMessageResponse> {
  if (!ctx.args) return text("用法: /supply <饰品关键词>");
  const searchTool = getCsqaqTool("search_items")!;
  const search = await callToolWithPolicy(ctx, searchTool, { search: ctx.args, page_index: 1, page_size: 3 });
  const searchData = resultData(search.data);
  const list = Array.isArray(searchData) ? searchData as Array<Record<string, unknown>> : [];
  if (list.length === 0) return text(`未找到饰品: ${ctx.args}`);
  const lines = [`## 存世量: ${escapeMarkdown(ctx.args)}`, ""];
  for (const item of list) {
    const id = Number(item.good_id ?? item.id);
    const tool = getCsqaqTool("get_item_statistic")!;
    const stat = await callToolWithPolicy(ctx, tool, { id });
    lines.push(`**${escapeMarkdown(item.name)}**`);
    lines.push(summarizeUnknown(resultData(stat.data), 4));
    lines.push("");
  }
  lines.push("> 普通数据缓存 15 分钟");
  return md(lines.join("\n"));
}

export async function handleDetail(ctx: CommandContext): Promise<QQMessageResponse> {
  if (!ctx.args) return text("用法: /detail <饰品关键词>");
  const searchTool = getCsqaqTool("search_items")!;
  const search = await callToolWithPolicy(ctx, searchTool, { search: ctx.args, page_index: 1, page_size: 1 });
  const searchData = resultData(search.data);
  const list = Array.isArray(searchData) ? searchData as Array<Record<string, unknown>> : [];
  if (list.length === 0) return text(`未找到饰品: ${ctx.args}`);
  const id = Number(list[0]!.good_id ?? list[0]!.id);
  const tool = getCsqaqTool("get_item_detail")!;
  const envelope = await callToolWithPolicy(ctx, tool, { id });
  return renderToolResult(tool, envelope);
}

export async function handleTrend(ctx: CommandContext): Promise<QQMessageResponse> {
  const tool = getCsqaqTool("get_monitor_trends")!;
  const envelope = await callToolWithPolicy(ctx, tool, { page_index: 1, page_size: 10, ...(ctx.args ? { search: ctx.args } : {}) });
  return renderToolResult(tool, envelope);
}

export async function handleWear(ctx: CommandContext): Promise<QQMessageResponse> {
  const tool = getSteamDtTool(ctx.args.includes("inspectUrl=") ? "steamdt_get_wear_by_inspect_url" : "steamdt_get_wear_by_asmd")!;
  const args = parseKeyValueArgs(ctx.args, tool);
  const envelope = await callToolWithPolicy(ctx, tool, args);
  return renderToolResult(tool, envelope);
}

export async function handleInspect(ctx: CommandContext): Promise<QQMessageResponse> {
  const tool = getSteamDtTool(ctx.args.includes("inspectUrl=") ? "steamdt_get_inspect_by_url" : "steamdt_get_inspect_by_asmd")!;
  const args = parseKeyValueArgs(ctx.args, tool);
  const envelope = await callToolWithPolicy(ctx, tool, args);
  return renderToolResult(tool, envelope);
}

export async function handleExchange(ctx: CommandContext): Promise<QQMessageResponse> {
  const tool = getCsqaqTool("get_exchange_detail")!;
  const args = { page_index: 1, res: 0, platforms: "BUFF", sort_by: 0, ...parseKeyValueArgs(ctx.args, tool) };
  const envelope = await callToolWithPolicy(ctx, tool, args);
  return renderToolResult(tool, envelope);
}

export async function handleCollections(ctx: CommandContext): Promise<QQMessageResponse> {
  if (ctx.args.trim()) {
    const tool = getCsqaqTool("get_collection_items")!;
    const args = parseKeyValueArgs(ctx.args, tool);
    const envelope = await callToolWithPolicy(ctx, tool, args);
    return renderToolResult(tool, envelope);
  }
  const tool = getCsqaqTool("get_collections")!;
  const envelope = await callToolWithPolicy(ctx, tool, {});
  return renderToolResult(tool, envelope);
}

export async function handleInventory(ctx: CommandContext): Promise<QQMessageResponse> {
  const tool = getCsqaqTool("get_task_inventory")!;
  const args: Record<string, unknown> = { page_index: 1, page_size: 20, ...parseKeyValueArgs(ctx.args, tool) };
  if (args.task_id == null && args.snapshot_id == null) return text("用法: /inventory task_id=123 page_size=20");
  const envelope = await callToolWithPolicy(ctx, tool, args);
  return renderToolResult(tool, envelope);
}

const commandMap: Record<string, (ctx: CommandContext) => Promise<QQMessageResponse>> = {
  help: () => handleHelp(),
  帮助: () => handleHelp(),
  search: handleSearch,
  price: handlePrice,
  查价: handlePrice,
  index: handleIndex,
  大盘: handleIndex,
  kline: handleKline,
  case: handleCase,
  supply: handleSupply,
  detail: handleDetail,
  trend: handleTrend,
  wear: handleWear,
  inspect: handleInspect,
  exchange: handleExchange,
  collections: handleCollections,
  inventory: handleInventory,
  snapshot: handleSnapshot,
  分析数据: handleSnapshot,
  steamdt: (ctx) => handleRawProvider(ctx, "steamdt"),
  csqaq: (ctx) => handleRawProvider(ctx, "csqaq"),
};

export async function routeCommand(ctx: CommandContext): Promise<QQMessageResponse> {
  const handler = commandMap[ctx.command];
  if (!handler) {
    return text(`未知命令: /${ctx.command}\n发送 /help 查看说明。`);
  }
  try {
    return await handler(ctx);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return md(`## 查询失败\n\n${escapeMarkdown(message)}\n\n发送 \`/help\` 查看命令说明。`);
  }
}

export async function routeNaturalIntent(ctx: CommandContext, intent: NaturalIntent): Promise<QQMessageResponse> {
  try {
    if (intent.type === "help") return handleHelp();
    if (intent.type === "index") return handleIndex(ctx);
    if (intent.type === "case") return handleCase(ctx);
    if (intent.type === "collections") return handleCollections({ ...ctx, args: "" });
    if (intent.type === "trend") return handleTrend({ ...ctx, args: "" });
    if (intent.type === "exchange") return handleExchange({ ...ctx, args: "" });
    if (intent.type === "inventory") return handleInventory({ ...ctx, args: `task_id=${intent.taskId}` });
    if (intent.type === "wear") return handleWear({ ...ctx, args: intent.args });
    if (intent.type === "inspect") return handleInspect({ ...ctx, args: intent.args });
    if (intent.type === "kline") return handleKline({ ...ctx, args: intent.query });
    if (intent.type === "detail") return handleDetail({ ...ctx, args: intent.query });
    if (intent.type === "supply") return handleSupply({ ...ctx, args: intent.query });
    if (intent.type === "snapshot") return handleSnapshot({ ...ctx, args: intent.query });
    if (intent.type === "item") return handleNaturalItemQuery(ctx, intent.query);
    return handleHelp();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return md(`## 查询失败\n\n${escapeMarkdown(message)}\n\n发送 \`帮助\` 查看使用说明。`);
  }
}
