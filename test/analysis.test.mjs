import assert from "node:assert/strict";
import test from "node:test";

import { routeNaturalIntent } from "../build/commands/index.js";

const context = {
  rawContent: "分析数据 USP次时代",
  command: "natural",
  args: "",
  isGroup: true,
  chatType: "group",
  userId: "test-user",
  groupId: "test-group",
  messageId: "test-message",
};

test("ambiguous analysis requests return candidates without provider calls", async () => {
  const response = await routeNaturalIntent(context, { type: "snapshot", query: "USP次时代" });
  const content = response.markdown?.content ?? response.content;
  assert.match(content, /无法生成分析数据包/);
  assert.match(content, /M4A1消音版/);
});
