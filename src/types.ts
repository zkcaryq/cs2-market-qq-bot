export interface QQGatewayUrl {
  url: string;
  shards?: number;
  session_start_limit?: {
    total: number;
    remaining: number;
    reset_after: number;
    max_concurrency: number;
  };
}

export interface QQAccessToken {
  access_token: string;
  expires_in: number;
}

export interface QQWSPayload {
  op: number;
  d?: unknown;
  s?: number;
  t?: string;
  id?: string;
}

export type QQChatType = "c2c" | "group";

export interface QQMessageEvent {
  id: string;
  author: {
    user_openid?: string;
    member_openid?: string;
  };
  content: string;
  timestamp: string;
  group_openid?: string;
  attachments?: Array<{
    content_type: string;
    filename: string;
    url: string;
  }>;
}

export interface QQInteractionEvent {
  id: string;
  type: number;
  scene: string;
  chat_type: number;
  user_openid: string;
  group_openid?: string;
  group_member_openid?: string;
  data: {
    resolved: {
      button_data: string;
      button_id: string;
    };
  };
}

export interface CommandContext {
  rawContent: string;
  command: string;
  args: string;
  isGroup: boolean;
  chatType: QQChatType;
  userId: string;
  groupId?: string;
  messageId: string;
}

export interface SteamDTBaseItem {
  name: string;
  marketHashName: string;
  platformList?: Record<string, { itemId: string }>;
}

export type CommandHandler = (ctx: CommandContext) => Promise<QQMessageResponse>;

export interface QQKeyboardButton {
  id: string;
  label: string;
  data: string;
  style?: 0 | 1;
}

export interface QQMessageResponse {
  content: string;
  msg_type: 0 | 2;
  markdown?: { content: string };
  keyboard?: {
    buttons: QQKeyboardButton[];
  };
}

export type ToolProvider = "steamdt" | "csqaq";

export type ToolParamType = "string" | "number" | "boolean" | "array" | "json";

export interface ToolParamDefinition {
  type: ToolParamType;
  required?: boolean;
  description: string;
  default?: unknown;
  enum?: readonly (string | number | boolean)[];
  aliases?: readonly string[];
}

export interface ToolDefinition {
  provider: ToolProvider;
  name: string;
  category: string;
  summary: string;
  params: Record<string, ToolParamDefinition>;
  cache: "default" | "none";
  adminOnly?: boolean;
  highCost?: boolean;
  noNotifyUrl?: boolean;
  example: string;
}

export interface ToolCallEnvelope<T = unknown> {
  data: T;
  cached: boolean;
  stale?: boolean;
  cachedAt: number;
  cacheTtlMs: number;
  cacheProfile?: string;
}
