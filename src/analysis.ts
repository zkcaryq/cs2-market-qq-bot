import { getCsqaqTool } from "./clients/csqaq.js";
import { getSteamDtTool } from "./clients/steamdt.js";
import type { SteamDTBaseItem } from "./clients/steamdt.js";
import { executeTool } from "./tool-executor.js";
import type { ToolExecutionEnvelope } from "./tool-executor.js";

export type AnalysisDataPoint = {
  data: Record<string, unknown>;
  cached: boolean;
  stale: boolean;
  createdAt: number;
  cacheProfile: string;
};

export type MarketAnalysisBundle = {
  schemaVersion: 1;
  generatedAt: string;
  item: { name: string; marketHashName: string };
  steamdt: {
    price: AnalysisDataPoint;
    average7d: AnalysisDataPoint;
    itemKline: AnalysisDataPoint;
    broadIndex: AnalysisDataPoint;
  };
  csqaq: {
    search: AnalysisDataPoint;
    detail?: AnalysisDataPoint;
    statistic?: AnalysisDataPoint;
  };
  interpretationPolicy: "data-only-agent-analysis-required";
};

function point(envelope: ToolExecutionEnvelope): AnalysisDataPoint {
  return {
    data: envelope.data,
    cached: envelope.cached,
    stale: envelope.stale,
    createdAt: envelope.createdAt,
    cacheProfile: envelope.cacheProfile,
  };
}

function resultData(result: Record<string, unknown>): unknown {
  return result.data ?? result;
}

function firstCsqaqId(result: Record<string, unknown>): number | undefined {
  const data = resultData(result);
  const list = Array.isArray(data) ? data : Array.isArray((data as Record<string, unknown>)?.data)
    ? (data as Record<string, unknown>).data as unknown[]
    : [];
  const first = list[0] as Record<string, unknown> | undefined;
  const id = Number(first?.good_id ?? first?.id);
  return Number.isFinite(id) ? id : undefined;
}

export async function buildMarketAnalysisBundle(item: SteamDTBaseItem): Promise<MarketAnalysisBundle> {
  const priceTool = getSteamDtTool("steamdt_get_price_single")!;
  const averageTool = getSteamDtTool("steamdt_get_price_avg7d")!;
  const klineTool = getSteamDtTool("steamdt_get_item_kline")!;
  const broadTool = getSteamDtTool("steamdt_get_broad_index")!;
  const searchTool = getCsqaqTool("search_items")!;

  const [price, average7d, itemKline, broadIndex, search] = await Promise.all([
    executeTool(priceTool, { marketHashName: item.marketHashName }),
    executeTool(averageTool, { marketHashName: item.marketHashName, days: 7 }),
    executeTool(klineTool, { marketHashName: item.marketHashName, type: 1 }),
    executeTool(broadTool, {}),
    executeTool(searchTool, { search: item.name, page_index: 1, page_size: 3 }),
  ]);

  const goodId = firstCsqaqId(search.data);
  let detail: ToolExecutionEnvelope | undefined;
  let statistic: ToolExecutionEnvelope | undefined;
  if (goodId != null) {
    [detail, statistic] = await Promise.all([
      executeTool(getCsqaqTool("get_item_detail")!, { id: goodId }),
      executeTool(getCsqaqTool("get_item_statistic")!, { id: goodId }),
    ]);
  }

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    item: { name: item.name, marketHashName: item.marketHashName },
    steamdt: {
      price: point(price),
      average7d: point(average7d),
      itemKline: point(itemKline),
      broadIndex: point(broadIndex),
    },
    csqaq: {
      search: point(search),
      ...(detail ? { detail: point(detail) } : {}),
      ...(statistic ? { statistic: point(statistic) } : {}),
    },
    interpretationPolicy: "data-only-agent-analysis-required",
  };
}
