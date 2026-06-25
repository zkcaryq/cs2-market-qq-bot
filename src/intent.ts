export type NaturalIntent =
  | { type: "help" }
  | { type: "index" }
  | { type: "kline" | "detail" | "supply" | "snapshot"; query: string }
  | { type: "case" | "collections" | "trend" | "exchange" }
  | { type: "inventory"; taskId: number }
  | { type: "wear" | "inspect"; args: string }
  | { type: "item"; query: string };

const HELP_ALIASES = new Set([
  "帮助",
  "菜单",
  "功能",
  "怎么用",
  "如何使用",
  "使用说明",
]);

const INDEX_ALIASES = new Set([
  "大盘",
  "大盘指数",
  "大盘行情",
  "大盘走势",
  "今日大盘",
  "今天大盘",
  "市场",
  "行情",
  "今日行情",
  "今天行情",
  "市场行情",
  "市场情况",
  "市场走势",
  "cs2大盘",
  "cs2市场",
  "cs2行情",
  "cs2市场行情",
]);

type KeywordOnlyIntentType = "case" | "collections" | "trend" | "exchange";

const KEYWORD_ONLY_INTENTS: Array<{
  type: KeywordOnlyIntentType;
  aliases: Set<string>;
  patterns?: RegExp[];
}> = [
  {
    type: "case",
    aliases: new Set(["箱子", "箱子roi", "箱子收益", "武器箱roi", "武器箱收益", "开箱收益"]),
    patterns: [/^(?:箱子|武器箱)(?:roi|收益|排行|排名)?$/iu],
  },
  {
    type: "collections",
    aliases: new Set(["收藏品", "收藏品列表", "武器箱列表", "箱子列表", "容器列表"]),
  },
  {
    type: "trend",
    aliases: new Set(["库存趋势", "库存变化", "库存动态", "监控趋势", "监控动态", "全站库存"]),
  },
  {
    type: "exchange",
    aliases: new Set(["挂刀", "挂刀行情", "搬砖", "搬砖机会", "套利", "套利机会", "倒挂"]),
    patterns: [/^(?:挂刀|搬砖|套利|倒挂)(?:行情|机会)?$/u],
  },
];

const QUERY_PREFIXES = [
  /^(?:麻烦)?(?:帮我)?(?:查一下|查一查|查询|查价|搜索|搜一下|看看|看一下)\s*/u,
  /^(?:饰品|皮肤)?价格\s*[:：]?\s*/u,
];

const QUERY_SUFFIXES = [
  /\s*(?:的)?(?:现在)?(?:多少钱|什么价|什么价格|价格多少|价格怎么样|价格)\s*[?？!！。]*$/u,
];

function normalizeMessage(value: string): string {
  return value.replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/\s+/g, " ").trim();
}

function compactPhrase(value: string): string {
  return value.toLowerCase().replace(/[\s?？!！,，。:：]/g, "");
}

function stripQueryWords(value: string): string {
  let result = value.trim();
  for (const pattern of QUERY_PREFIXES) result = result.replace(pattern, "").trim();
  for (const pattern of QUERY_SUFFIXES) result = result.replace(pattern, "").trim();
  return result.replace(/^[：:，,。\s]+|[：:，,。\s]+$/g, "").trim();
}

function isIndexPhrase(value: string): boolean {
  const compact = compactPhrase(value);
  if (INDEX_ALIASES.has(compact)) return true;
  return /^(?:现在)?(?:cs2)?(?:市场)?大盘(?:指数|行情|走势)?(?:怎么样|如何|什么情况)?$/u.test(compact)
    || /^(?:现在)?(?:cs2)?市场(?:行情|走势)(?:怎么样|如何|什么情况)?$/u.test(compact);
}

function matchKeywordOnlyIntent(compact: string): KeywordOnlyIntentType | null {
  for (const group of KEYWORD_ONLY_INTENTS) {
    if (group.aliases.has(compact)) return group.type;
    if (group.patterns?.some((pattern) => pattern.test(compact))) return group.type;
  }
  return null;
}

function extractQuery(message: string, prefixes: RegExp[], suffixes: RegExp[] = []): string | null {
  for (const pattern of prefixes) {
    const match = message.match(pattern);
    const query = match?.[1]?.trim();
    if (query) return query;
  }
  for (const pattern of suffixes) {
    const match = message.match(pattern);
    const query = match?.[1]?.trim();
    if (query) return query;
  }
  return null;
}

function cleanAnalysisQuery(value: string): string {
  return stripQueryWords(value)
    .replace(/\s*(?:吗|么|呀|呢)\s*[?？!！。]*$/u, "")
    .trim();
}

function extractAnalysisQuery(message: string): string | null {
  const query = extractQuery(
    message,
    [
      /^(?:帮我)?(?:分析一下|分析|判断一下|评估一下|预测一下|预测|看看风险|风险分析)\s*[:：]?\s*(.+)$/u,
      /^(?:智能体分析|ai分析|AI分析|llm分析|LLM分析)\s*[:：]?\s*(.+)$/u,
      /^(?:建议买|值得买|要不要买|能不能买|该不该买|可以入|能入|适合入|抄底|出货|囤货)\s*[:：]?\s*(.+)$/u,
    ],
    [
      /^(.+?)\s*(?:走势分析|价格分析|风险分析)$/u,
      /^(.+?)\s*(?:未来走势|未来走势怎么样|后续走势|后续走势怎么样|后面怎么走|后续怎么看|会涨吗|会跌吗|能入吗|值得买吗|建议买吗|能买吗|该买吗|要不要买|适合买吗|可以买吗|风险怎么样|怎么看|怎么操作)[?？]?$/u,
    ],
  );
  if (!query) return null;
  const cleaned = cleanAnalysisQuery(query);
  if (cleaned.length < 2 || cleaned.length > 80) return null;
  return cleaned;
}

export function parseNaturalIntent(content: string): NaturalIntent | null {
  const message = normalizeMessage(content);
  if (!message || message.startsWith("/")) return null;

  const compact = compactPhrase(message);
  if (HELP_ALIASES.has(compact)) return { type: "help" };
  if (isIndexPhrase(message)) return { type: "index" };
  const keywordIntent = matchKeywordOnlyIntent(compact);
  if (keywordIntent) return { type: keywordIntent };

  const inventory = message.match(/^(?:库存任务|监控任务)\s*[:：#]?\s*(\d+)$/u);
  if (inventory) return { type: "inventory", taskId: Number(inventory[1]) };

  const snapshot = extractQuery(message, [/^(?:分析数据|数据包|市场快照)\s*[:：]?\s*(.+)$/u]);
  if (snapshot) return { type: "snapshot", query: snapshot };
  const analysisQuery = extractAnalysisQuery(message);
  if (analysisQuery) {
    if (isIndexPhrase(analysisQuery)) return { type: "index" };
    return { type: "snapshot", query: analysisQuery };
  }
  const kline = extractQuery(
    message,
    [/^(?:k线|K线|走势|价格走势)\s*[:：]?\s*(.+)$/u],
    [/^(.+?)\s*(?:k线|K线|价格走势)$/u],
  );
  if (kline) return { type: "kline", query: kline };
  const detail = extractQuery(message, [/^(?:详情|饰品详情|资料)\s*[:：]?\s*(.+)$/u]);
  if (detail) return { type: "detail", query: detail };
  const supply = extractQuery(message, [/^(?:存世量|持有量)\s*[:：]?\s*(.+)$/u]);
  if (supply) return { type: "supply", query: supply };
  const wear = message.match(/^(?:磨损|查磨损)\s+(.+)$/u);
  if (wear) return { type: "wear", args: wear[1]!.trim() };
  const inspect = message.match(/^(?:检视图|生成检视图)\s+(.+)$/u);
  if (inspect) return { type: "inspect", args: inspect[1]!.trim() };

  const query = stripQueryWords(message);
  if (isIndexPhrase(query)) return { type: "index" };
  if (HELP_ALIASES.has(compactPhrase(query))) return { type: "help" };
  if (query.length < 2 || query.length > 80) return null;
  return { type: "item", query };
}

export function splitSearchTerms(query: string): string[] {
  const normalized = stripQueryWords(normalizeMessage(query))
    .replace(/[|｜()（）[\]【】{}<>《》/\\\-_+]+/g, " ")
    .trim();
  const matches = normalized.match(/[a-zA-Z0-9]+|[\u3400-\u9fff]+/g) ?? [];
  const terms = matches
    .map((term) => term.trim())
    .filter((term) => term.length >= 2 && !/^(?:cs2|饰品|皮肤)$/iu.test(term));

  return [...new Set(terms.reverse())];
}
