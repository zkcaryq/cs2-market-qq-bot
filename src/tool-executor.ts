import { cacheKey, getCached } from "./cache.js";
import { callCsqaqTool } from "./clients/csqaq.js";
import { callSteamDtTool } from "./clients/steamdt.js";
import { runRateLimited } from "./rate-limit.js";
import { getToolExecutionPolicy } from "./tool-policy.js";
import type { CacheProfileName } from "./tool-policy.js";
import type { ToolDefinition } from "./types.js";

export type ToolExecutionEnvelope<T extends Record<string, unknown> = Record<string, unknown>> = {
  data: T;
  cached: boolean;
  stale: boolean;
  createdAt: number;
  ttlMs: number;
  cacheProfile: CacheProfileName;
};

export async function executeTool<T extends Record<string, unknown> = Record<string, unknown>>(
  definition: ToolDefinition,
  args: Record<string, unknown>,
): Promise<ToolExecutionEnvelope<T>> {
  const policy = getToolExecutionPolicy(definition, args);
  const key = cacheKey([definition.provider, definition.name, args]);
  const providerCall = () => definition.provider === "steamdt"
    ? callSteamDtTool(definition.name, args) as Promise<T>
    : callCsqaqTool(definition.name, args) as Promise<T>;
  const limiterKey = definition.provider === "csqaq" ? "csqaq:provider" : `${definition.provider}:${definition.name}`;
  const loader = () => runRateLimited(
    limiterKey,
    policy.minIntervalMs,
    providerCall,
    policy.maxWaitMs,
  );
  const result = await getCached(key, loader, {
    enabled: policy.cacheProfile !== "none",
    ttlMs: policy.ttlMs,
    staleMs: policy.staleMs,
    persist: policy.persist,
  });
  return {
    data: result.value,
    cached: result.cached,
    stale: result.stale,
    createdAt: result.createdAt,
    ttlMs: result.ttlMs,
    cacheProfile: policy.cacheProfile,
  };
}
