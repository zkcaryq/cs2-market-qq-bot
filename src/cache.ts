import { createHash } from "node:crypto";
import { mkdir, readFile, rename, rm, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

const DEFAULT_TTL_MS = 15 * 60 * 1000;
const MAX_MEMORY_ENTRIES = 500;
const DEFAULT_CACHE_DIR = join(process.cwd(), ".cache", "query-cache");

type CacheEntry<T> = {
  key: string;
  value: T;
  expiresAt: number;
  staleUntil: number;
  createdAt: number;
};

export type CacheResult<T> = {
  value: T;
  cached: boolean;
  stale: boolean;
  createdAt: number;
  ttlMs: number;
};

export type CacheOptions<T> = {
  ttlMs?: number;
  staleMs?: number;
  enabled?: boolean;
  persist?: boolean;
  cacheDir?: string;
  isCacheable?: (value: T) => boolean;
};

const cache = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<CacheResult<unknown>>>();
const initializedDirs = new Map<string, Promise<void>>();

function stableStringify(value: unknown): string {
  if (value == null || typeof value !== "object") return JSON.stringify(value) ?? String(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableStringify(obj[key])}`)
    .join(",")}}`;
}

function remember<T>(key: string, entry: CacheEntry<T>) {
  cache.delete(key);
  cache.set(key, entry as CacheEntry<unknown>);
  while (cache.size > MAX_MEMORY_ENTRIES) {
    const oldest = cache.keys().next().value as string | undefined;
    if (!oldest) break;
    cache.delete(oldest);
  }
}

function cacheFilePath(key: string, cacheDir: string): string {
  const hash = createHash("sha256").update(key).digest("hex");
  return join(cacheDir, `${hash}.json`);
}

function ensureCacheDir(cacheDir: string): Promise<void> {
  const active = initializedDirs.get(cacheDir);
  if (active) return active;
  const promise = mkdir(cacheDir, { recursive: true }).then(() => undefined);
  initializedDirs.set(cacheDir, promise);
  return promise;
}

async function readPersistent<T>(key: string, cacheDir: string, now: number): Promise<CacheEntry<T> | undefined> {
  const path = cacheFilePath(key, cacheDir);
  try {
    const parsed = JSON.parse(await readFile(path, "utf8")) as CacheEntry<T>;
    if (parsed.key !== key || !Number.isFinite(parsed.createdAt) || !Number.isFinite(parsed.expiresAt) || !Number.isFinite(parsed.staleUntil)) {
      return undefined;
    }
    if (parsed.staleUntil <= now) {
      void unlink(path).catch(() => undefined);
      return undefined;
    }
    remember(key, parsed);
    return parsed;
  } catch {
    return undefined;
  }
}

async function writePersistent<T>(entry: CacheEntry<T>, cacheDir: string): Promise<void> {
  await ensureCacheDir(cacheDir);
  const path = cacheFilePath(entry.key, cacheDir);
  const temp = `${path}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temp, JSON.stringify(entry), "utf8");
  try {
    await rename(temp, path);
  } catch {
    await unlink(path).catch(() => undefined);
    await rename(temp, path);
  }
}

function defaultCacheable(value: unknown): boolean {
  if (value == null || typeof value !== "object") return true;
  const obj = value as Record<string, unknown>;
  if (obj.success === false || obj._mcpError === true || obj.errorCode === -99) return false;
  if (typeof obj._httpStatus === "number" && obj._httpStatus >= 400) return false;
  return true;
}

export function cacheKey(parts: readonly unknown[]): string {
  return parts.map(stableStringify).join("|");
}

export function clearCache() {
  cache.clear();
  inFlight.clear();
}

export async function clearPersistentCache(cacheDir = DEFAULT_CACHE_DIR) {
  clearCache();
  initializedDirs.delete(cacheDir);
  await rm(cacheDir, { recursive: true, force: true });
}

export function getCacheStats() {
  return { entries: cache.size, inFlight: inFlight.size, maxEntries: MAX_MEMORY_ENTRIES };
}

async function loadAndStore<T>(
  key: string,
  loader: () => Promise<T>,
  options: Required<Pick<CacheOptions<T>, "ttlMs" | "staleMs" | "persist" | "cacheDir">> & CacheOptions<T>,
): Promise<CacheResult<T>> {
  const active = inFlight.get(key) as Promise<CacheResult<T>> | undefined;
  if (active) return active;

  const promise = (async () => {
    const value = await loader();
    const createdAt = Date.now();
    const isCacheable = options.isCacheable ?? defaultCacheable;
    if (isCacheable(value)) {
      const entry: CacheEntry<T> = {
        key,
        value,
        createdAt,
        expiresAt: createdAt + options.ttlMs,
        staleUntil: createdAt + options.ttlMs + options.staleMs,
      };
      remember(key, entry);
      if (options.persist) {
        await writePersistent(entry, options.cacheDir).catch((err) => {
          const message = err instanceof Error ? err.message : String(err);
          console.warn(`[Cache] Persistent write skipped: ${message}`);
        });
      }
    }
    return { value, cached: false, stale: false, createdAt, ttlMs: options.ttlMs };
  })();

  inFlight.set(key, promise as Promise<CacheResult<unknown>>);
  try {
    return await promise;
  } finally {
    inFlight.delete(key);
  }
}

export async function getCached<T>(
  key: string,
  loader: () => Promise<T>,
  options: CacheOptions<T> = {},
): Promise<CacheResult<T>> {
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const staleMs = options.staleMs ?? 0;
  const enabled = options.enabled !== false && ttlMs > 0;
  const persist = options.persist === true;
  const cacheDir = options.cacheDir ?? DEFAULT_CACHE_DIR;
  const now = Date.now();

  if (!enabled) {
    return { value: await loader(), cached: false, stale: false, createdAt: now, ttlMs: 0 };
  }

  let existing = cache.get(key) as CacheEntry<T> | undefined;
  if (!existing && persist) existing = await readPersistent<T>(key, cacheDir, now);

  if (existing && existing.expiresAt > now) {
    remember(key, existing);
    return { value: existing.value, cached: true, stale: false, createdAt: existing.createdAt, ttlMs };
  }

  const resolvedOptions = { ...options, ttlMs, staleMs, persist, cacheDir };
  if (existing && existing.staleUntil > now) {
    void loadAndStore(key, loader, resolvedOptions).catch((err) => {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`[Cache] Background refresh failed (${cacheFilePath(key, cacheDir).split(/[\\/]/).pop()}): ${message}`);
    });
    return { value: existing.value, cached: true, stale: true, createdAt: existing.createdAt, ttlMs };
  }

  return loadAndStore(key, loader, resolvedOptions);
}

export const DEFAULT_CACHE_TTL_MS = DEFAULT_TTL_MS;
export const DEFAULT_QUERY_CACHE_DIR = DEFAULT_CACHE_DIR;
