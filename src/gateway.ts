import { getAccessToken, getAccessTokenSync } from "./auth.js";
import type { QQInteractionEvent, QQMessageEvent, QQMessageResponse, QQWSPayload } from "./types.js";

const API_BASE = "https://api.sgroup.qq.com";
const INTENTS = (1 << 25) | (1 << 26);

export type EventHandler = {
  onReady?: () => void;
  onC2CMessage?: (event: QQMessageEvent) => void;
  onGroupAtMessage?: (event: QQMessageEvent) => void;
  onInteraction?: (event: QQInteractionEvent) => void;
};

let ws: import("ws").WebSocket | null = null;
let sessionId: string | null = null;
let lastSeq: number | null = null;
let heartbeatInterval = 45_000;
let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let handler: EventHandler | null = null;
let shouldReconnect = true;
let reconnectAttempts = 0;
let awaitingHeartbeatAck = false;

async function getGatewayUrl(): Promise<string> {
  const token = await getAccessToken();
  const res = await fetch(`${API_BASE}/gateway`, {
    headers: { Authorization: `QQBot ${token}` },
  });
  if (!res.ok) throw new Error(`获取 Gateway 失败: HTTP ${res.status}`);
  const data = await res.json() as { url: string };
  return data.url;
}

export async function connect(evtHandler: EventHandler) {
  handler = evtHandler;
  shouldReconnect = true;
  await getAccessToken();

  const gatewayUrl = await getGatewayUrl();
  console.log(`[Gateway] Connecting: ${gatewayUrl}`);

  ws = new (await import("ws")).WebSocket(gatewayUrl);
  ws.on("open", () => console.log("[Gateway] WebSocket connected"));
  ws.on("message", (data: Buffer) => {
    try {
      handlePayload(JSON.parse(data.toString()) as QQWSPayload);
    } catch (err) {
      console.error("[Gateway] Payload parse failed:", err);
    }
  });
  ws.on("close", (code: number, reason: Buffer) => {
    console.log(`[Gateway] Closed: code=${code} reason=${reason.toString()}`);
    stopHeartbeat();
    awaitingHeartbeatAck = false;
    if (shouldReconnect) scheduleReconnect(evtHandler, code);
  });
  ws.on("error", (err: Error) => console.error("[Gateway] WebSocket error:", err.message));
}

function scheduleReconnect(evtHandler: EventHandler, code: number) {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  const baseDelay = code === 4009 ? 1_000 : 3_000;
  const delay = Math.min(30_000, baseDelay * 2 ** Math.min(reconnectAttempts, 4));
  reconnectAttempts++;
  console.log(`[Gateway] Reconnecting in ${delay}ms`);
  reconnectTimer = setTimeout(() => void connect(evtHandler), delay);
}

function handlePayload(payload: QQWSPayload) {
  if (payload.s != null) lastSeq = payload.s;

  switch (payload.op) {
    case 10:
      heartbeatInterval = Number((payload.d as { heartbeat_interval: number }).heartbeat_interval) || 45_000;
      console.log(`[Gateway] Hello heartbeat=${heartbeatInterval}ms`);
      if (sessionId && lastSeq != null) sendResume();
      else sendIdentify();
      break;
    case 0:
      handleDispatch(payload.t ?? "", payload.d as Record<string, unknown>);
      break;
    case 11:
      awaitingHeartbeatAck = false;
      break;
    case 7:
      console.log("[Gateway] Server requested reconnect");
      ws?.close(4009, "server requested reconnect");
      break;
    case 9:
      console.log("[Gateway] Invalid session, falling back to Identify");
      sessionId = null;
      lastSeq = null;
      setTimeout(() => sendIdentify(), 2_000);
      break;
    default:
      console.log(`[Gateway] Unknown opcode: ${payload.op}`);
  }
}

function sendIdentify() {
  const token = getAccessTokenSync();
  if (!token) return;
  sendWs({
    op: 2,
    d: {
      token: `QQBot ${token}`,
      intents: INTENTS,
      shard: [0, 1],
      properties: { $os: "windows", $browser: "qq-bot", $device: "qq-bot" },
    },
  });
}

function sendResume() {
  const token = getAccessTokenSync();
  if (!token || !sessionId || lastSeq == null) {
    sendIdentify();
    return;
  }
  sendWs({
    op: 6,
    d: {
      token: `QQBot ${token}`,
      session_id: sessionId,
      seq: lastSeq,
    },
  });
}

function sendHeartbeat() {
  if (awaitingHeartbeatAck) {
    console.warn("[Gateway] Heartbeat ACK timeout, reconnecting");
    ws?.close(4009, "heartbeat ack timeout");
    return;
  }
  awaitingHeartbeatAck = true;
  sendWs({ op: 1, d: lastSeq });
}

function sendWs(payload: Record<string, unknown>) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(payload));
}

function startHeartbeat() {
  stopHeartbeat();
  awaitingHeartbeatAck = false;
  heartbeatTimer = setInterval(sendHeartbeat, heartbeatInterval);
  sendHeartbeat();
}

function stopHeartbeat() {
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  heartbeatTimer = null;
}

function handleDispatch(eventType: string, data: Record<string, unknown>) {
  switch (eventType) {
    case "READY":
      sessionId = String(data.session_id);
      reconnectAttempts = 0;
      console.log(`[Gateway] Ready session=${sessionId}`);
      startHeartbeat();
      handler?.onReady?.();
      break;
    case "RESUMED":
      reconnectAttempts = 0;
      console.log("[Gateway] Resumed");
      startHeartbeat();
      break;
    case "C2C_MESSAGE_CREATE":
      handler?.onC2CMessage?.(data as unknown as QQMessageEvent);
      break;
    case "GROUP_AT_MESSAGE_CREATE":
      handler?.onGroupAtMessage?.(data as unknown as QQMessageEvent);
      break;
    case "INTERACTION_CREATE":
      handler?.onInteraction?.(data as unknown as QQInteractionEvent);
      break;
    default:
      break;
  }
}

export function sendC2CMessage(openid: string, content: string, msgId: string) {
  return sendMessage(`/v2/users/${openid}/messages`, { content, msg_type: 0, msg_id: msgId, msg_seq: 1 });
}

export function sendC2CMarkdown(openid: string, markdownContent: string, msgId: string, response?: QQMessageResponse) {
  return sendMessage(`/v2/users/${openid}/messages`, {
    msg_type: 2,
    markdown: { content: markdownContent },
    ...(response?.keyboard ? { keyboard: toKeyboard(response.keyboard.buttons) } : {}),
    msg_id: msgId,
    msg_seq: 1,
  });
}

export function sendGroupMessage(groupOpenid: string, content: string, msgId: string) {
  return sendMessage(`/v2/groups/${groupOpenid}/messages`, { content, msg_type: 0, msg_id: msgId, msg_seq: 1 });
}

export function sendGroupMarkdown(groupOpenid: string, markdownContent: string, msgId: string, response?: QQMessageResponse) {
  return sendMessage(`/v2/groups/${groupOpenid}/messages`, {
    msg_type: 2,
    markdown: { content: markdownContent },
    ...(response?.keyboard ? { keyboard: toKeyboard(response.keyboard.buttons) } : {}),
    msg_id: msgId,
    msg_seq: 1,
  });
}

export async function ackInteraction(interactionId: string, code = 0) {
  return sendOpenApi(`/interactions/${interactionId}`, { code }, "PUT");
}

async function sendMessage(path: string, body: Record<string, unknown>) {
  return sendOpenApi(path, body, "POST");
}

async function sendOpenApi(path: string, body: Record<string, unknown>, method: "POST" | "PUT", retried = false): Promise<unknown | null> {
  let token = getAccessTokenSync();
  if (!token) token = await getAccessToken();

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `QQBot ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (res.status === 401 && !retried) {
    await getAccessToken(true);
    return sendOpenApi(path, body, method, true);
  }

  if (!res.ok) {
    const traceId = res.headers.get("X-Tps-trace-ID") ?? "-";
    const text = await res.text();
    console.error(`[Gateway] OpenAPI failed HTTP ${res.status} trace=${traceId} body=${text.slice(0, 500)}`);
    return null;
  }
  if (res.status === 204) return {};
  return res.json().catch(() => ({}));
}

function toKeyboard(buttons: NonNullable<QQMessageResponse["keyboard"]>["buttons"]) {
  return {
    content: {
      rows: buttons.slice(0, 5).map((button) => ({
        buttons: [{
          id: button.id,
          render_data: {
            label: button.label,
            visited_label: button.label,
            style: button.style ?? 0,
          },
          action: {
            type: 1,
            permission: { type: 2 },
            data: button.data,
            unsupport_tips: "请升级 QQ 客户端后再试",
          },
        }],
      })),
    },
  };
}

export function disconnect() {
  shouldReconnect = false;
  stopHeartbeat();
  if (reconnectTimer) clearTimeout(reconnectTimer);
  ws?.close();
}
