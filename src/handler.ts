import type { CommandContext, QQInteractionEvent, QQMessageEvent, QQMessageResponse } from "./types.js";
import { routeCommand, routeNaturalIntent } from "./commands/index.js";
import { ackInteraction, sendC2CMarkdown, sendC2CMessage, sendGroupMarkdown, sendGroupMessage } from "./gateway.js";
import { parseNaturalIntent } from "./intent.js";

const C2C_REPLY_WINDOW_MS = 60 * 60 * 1000;
const GROUP_REPLY_WINDOW_MS = 5 * 60 * 1000;

function parseCommand(content: string): { command: string; args: string } | null {
  const trimmed = content.trim();
  if (!trimmed.startsWith("/")) return null;
  const spaceIdx = trimmed.indexOf(" ");
  if (spaceIdx === -1) return { command: trimmed.slice(1).toLowerCase(), args: "" };
  return {
    command: trimmed.slice(1, spaceIdx).toLowerCase(),
    args: trimmed.slice(spaceIdx + 1).trim(),
  };
}

function isWithinReplyWindow(timestamp: string, windowMs: number): boolean {
  const msgTime = new Date(timestamp).getTime();
  if (!Number.isFinite(msgTime)) return true;
  return Date.now() - msgTime < windowMs;
}

async function sendResponse(ctx: CommandContext, response: QQMessageResponse) {
  if (ctx.isGroup) {
    if (response.msg_type === 2 && response.markdown) {
      await sendGroupMarkdown(ctx.groupId!, response.markdown.content, ctx.messageId, response);
    } else {
      await sendGroupMessage(ctx.groupId!, response.content, ctx.messageId);
    }
    return;
  }
  if (response.msg_type === 2 && response.markdown) {
    await sendC2CMarkdown(ctx.userId, response.markdown.content, ctx.messageId, response);
  } else {
    await sendC2CMessage(ctx.userId, response.content, ctx.messageId);
  }
}

export async function onC2CMessage(event: QQMessageEvent) {
  if (!isWithinReplyWindow(event.timestamp, C2C_REPLY_WINDOW_MS)) {
    console.log("[Handler] C2C message outside 60 minute reply window, ignored");
    return;
  }

  const parsed = parseCommand(event.content);
  const natural = parsed ? null : parseNaturalIntent(event.content);
  if (!parsed && !natural) return;
  const userId = event.author.user_openid;
  if (!userId) return;

  const ctx: CommandContext = {
    rawContent: event.content,
    command: parsed?.command ?? "natural",
    args: parsed?.args ?? (natural?.type === "item" ? natural.query : ""),
    isGroup: false,
    chatType: "c2c",
    userId,
    messageId: event.id,
  };

  try {
    const response = parsed ? await routeCommand(ctx) : await routeNaturalIntent(ctx, natural!);
    await sendResponse(ctx, response);
  } catch (err) {
    console.error("[Handler] C2C command failed:", err);
    await sendC2CMessage(ctx.userId, "处理失败，请稍后重试。", ctx.messageId);
  }
}

export async function onGroupAtMessage(event: QQMessageEvent) {
  if (!isWithinReplyWindow(event.timestamp, GROUP_REPLY_WINDOW_MS)) {
    console.log("[Handler] Group message outside 5 minute reply window, ignored");
    return;
  }

  let content = event.content;
  content = content.replace(/<qqbot-at-user[^>]*\/>/g, "").trim();
  content = content.replace(/<@!?\d+>/g, "").trim();

  const parsed = parseCommand(content);
  const natural = parsed ? null : parseNaturalIntent(content);
  if (!parsed && !natural) return;
  const userId = event.author.member_openid;
  const groupId = event.group_openid;
  if (!userId || !groupId) return;

  const ctx: CommandContext = {
    rawContent: content,
    command: parsed?.command ?? "natural",
    args: parsed?.args ?? (natural?.type === "item" ? natural.query : ""),
    isGroup: true,
    chatType: "group",
    userId,
    groupId,
    messageId: event.id,
  };

  try {
    const response = parsed ? await routeCommand(ctx) : await routeNaturalIntent(ctx, natural!);
    await sendResponse(ctx, response);
  } catch (err) {
    console.error("[Handler] Group command failed:", err);
    await sendGroupMessage(ctx.groupId!, "处理失败，请稍后重试。", ctx.messageId);
  }
}

export async function onInteraction(event: QQInteractionEvent) {
  await ackInteraction(event.id, 0);
  console.log(`[Interaction] ACK ${event.id} ${event.data?.resolved?.button_id ?? ""}`);
}
