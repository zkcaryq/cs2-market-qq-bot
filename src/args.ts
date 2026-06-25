import type { ToolDefinition } from "./types.js";

export function splitArgs(input: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let quote: '"' | "'" | null = null;
  let depth = 0;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]!;
    if (quote) {
      current += ch;
      if (ch === quote && input[i - 1] !== "\\") quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === "{" || ch === "[") depth++;
    if (ch === "}" || ch === "]") depth = Math.max(0, depth - 1);
    if (/\s/.test(ch) && depth === 0) {
      if (current) tokens.push(current);
      current = "";
      continue;
    }
    current += ch;
  }
  if (current) tokens.push(current);
  return tokens;
}

function unquote(value: string): string {
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    return value.slice(1, -1);
  }
  return value;
}

function parseValue(raw: string): unknown {
  const value = unquote(raw.trim());
  if (value === "true") return true;
  if (value === "false") return false;
  if (value === "null") return null;
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  if ((value.startsWith("{") && value.endsWith("}")) || (value.startsWith("[") && value.endsWith("]"))) {
    return JSON.parse(value);
  }
  if (value.includes(",")) return value.split(",").map((part) => parseValue(part));
  return value;
}

export function parseKeyValueArgs(input: string, definition?: ToolDefinition): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const aliases = new Map<string, string>();
  if (definition) {
    for (const [name, param] of Object.entries(definition.params)) {
      aliases.set(name.toLowerCase(), name);
      for (const alias of param.aliases ?? []) aliases.set(alias.toLowerCase(), name);
    }
  }

  for (const token of splitArgs(input)) {
    const eqIdx = token.indexOf("=");
    if (eqIdx <= 0) throw new Error(`参数必须使用 key=value 格式: ${token}`);
    const rawKey = token.slice(0, eqIdx).trim();
    const rawValue = token.slice(eqIdx + 1);
    const key = aliases.get(rawKey.toLowerCase()) ?? rawKey;
    result[key] = parseValue(rawValue);
  }
  return result;
}

export function validateToolArgs(definition: ToolDefinition, args: Record<string, unknown>) {
  for (const [name, param] of Object.entries(definition.params)) {
    if (param.required && args[name] == null) {
      throw new Error(`缺少必填参数 ${name}`);
    }
    if (args[name] != null && param.enum && !param.enum.includes(args[name] as never)) {
      throw new Error(`${name} 只能是: ${param.enum.join(", ")}`);
    }
  }
  if (definition.noNotifyUrl && args.notifyUrl != null) {
    throw new Error("当前机器人没有公网域名，不支持 notifyUrl/异步回调；请去掉 notifyUrl 使用同步查询。");
  }
}

export function firstToken(input: string): { token: string; rest: string } {
  const [token = "", ...rest] = splitArgs(input);
  return { token, rest: rest.join(" ") };
}

export function usageForTool(definition: ToolDefinition): string {
  const params = Object.entries(definition.params);
  const lines = [`## ${definition.name}`, "", definition.summary, "", `示例: \`${definition.example}\``];
  if (params.length > 0) {
    lines.push("", "**参数:**");
    for (const [name, param] of params) {
      const required = param.required ? "必填" : "可选";
      const enums = param.enum ? ` 可选值: ${param.enum.join(", ")}` : "";
      lines.push(`- \`${name}\` (${required}, ${param.type}) - ${param.description}${enums}`);
    }
  }
  return lines.join("\n");
}
