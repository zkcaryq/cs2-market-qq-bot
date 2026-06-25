export function escapeMarkdown(value: unknown): string {
  return String(value ?? "-").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

export function formatMoney(value: unknown): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return "-";
  return `¥${num.toFixed(2)}`;
}

export function formatPercent(value: unknown): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return "-";
  return `${num > 0 ? "+" : ""}${num.toFixed(2)}%`;
}

export function formatCacheLabel(cached: boolean, createdAt: number, ttlMs: number, stale = false, profile?: string): string {
  const time = new Date(createdAt).toLocaleString("zh-CN", { hour12: false });
  if (!ttlMs) return `实时数据 ${time}`;
  const ageSeconds = Math.max(0, Math.floor((Date.now() - createdAt) / 1000));
  const source = stale ? "过期缓存，后台刷新中" : cached ? "缓存" : "新请求";
  const profileLabel = profile ? `/${profile}` : "";
  return `${source}数据${profileLabel} ${time}（${ageSeconds}秒前）`;
}

export function truncate(value: string, max = 3600): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 40)}\n\n> 内容较长，已截断。`;
}

export function summarizeUnknown(data: unknown, maxItems = 8): string {
  if (data == null) return "无数据";
  if (typeof data !== "object") return String(data);
  if (Array.isArray(data)) {
    if (data.length === 0) return "空列表";
    return data.slice(0, maxItems).map((item, index) => `${index + 1}. ${compactObject(item)}`).join("\n");
  }
  const obj = data as Record<string, unknown>;
  if (Array.isArray(obj.data)) {
    const list = obj.data.slice(0, maxItems).map((item, index) => `${index + 1}. ${compactObject(item)}`).join("\n");
    return `共 ${obj.data.length} 条\n${list}`;
  }
  return Object.entries(obj)
    .slice(0, maxItems)
    .map(([key, value]) => `- ${key}: ${compactValue(value)}`)
    .join("\n");
}

function compactObject(value: unknown): string {
  if (value == null || typeof value !== "object") return compactValue(value);
  const obj = value as Record<string, unknown>;
  const preferred = ["name", "marketHashName", "market_hash_name", "good_id", "id", "price", "sellPrice", "buyPrice", "roi", "count"];
  const parts: string[] = [];
  for (const key of preferred) {
    if (obj[key] != null) parts.push(`${key}=${compactValue(obj[key])}`);
  }
  if (parts.length > 0) return parts.join(" | ");
  return Object.entries(obj)
    .slice(0, 4)
    .map(([key, val]) => `${key}=${compactValue(val)}`)
    .join(" | ");
}

function compactValue(value: unknown): string {
  if (value == null) return "-";
  if (typeof value === "object") {
    if (Array.isArray(value)) return `[${value.length} items]`;
    return "{...}";
  }
  return escapeMarkdown(value);
}
