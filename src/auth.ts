import type { QQAccessToken } from "./types.js";

const API_BASE = "https://bots.qq.com";
const REFRESH_MARGIN_MS = 60 * 1000;

let currentToken: string | null = null;
let tokenExpiresAt = 0;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;

export function getAccessTokenSync(): string | null {
  if (!currentToken || Date.now() >= tokenExpiresAt) return null;
  return currentToken;
}

export async function getAccessToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh) {
    const cached = getAccessTokenSync();
    if (cached) return cached;
  }

  const appId = process.env.QQ_APP_ID;
  const appSecret = process.env.QQ_APP_SECRET;
  if (!appId || !appSecret) throw new Error("QQ_APP_ID / QQ_APP_SECRET 未配置");

  const res = await fetch(`${API_BASE}/app/getAppAccessToken`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ appId, clientSecret: appSecret }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`获取 QQ AccessToken 失败: HTTP ${res.status} ${text.slice(0, 200)}`);
  }

  const data = (await res.json()) as QQAccessToken;
  const expiresIn = Number(data.expires_in);
  currentToken = data.access_token;
  tokenExpiresAt = Date.now() + Math.max(0, expiresIn * 1000 - REFRESH_MARGIN_MS);
  scheduleRefresh();
  return currentToken;
}

export function clearAccessToken() {
  currentToken = null;
  tokenExpiresAt = 0;
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = null;
}

function scheduleRefresh() {
  if (refreshTimer) clearTimeout(refreshTimer);
  const delay = Math.max(5_000, tokenExpiresAt - Date.now());
  refreshTimer = setTimeout(async () => {
    try {
      console.log("[Auth] Refreshing QQ AccessToken...");
      await getAccessToken(true);
    } catch (err) {
      console.error("[Auth] AccessToken refresh failed:", err);
      refreshTimer = setTimeout(() => void getAccessToken(true).catch(console.error), 30_000);
    }
  }, delay);
}
