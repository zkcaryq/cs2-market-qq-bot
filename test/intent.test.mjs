import assert from "node:assert/strict";
import test from "node:test";

import { parseNaturalIntent, splitSearchTerms } from "../build/intent.js";

test("recognizes broad-market aliases and conversational phrases", () => {
  assert.deepEqual(parseNaturalIntent("大盘"), { type: "index" });
  assert.deepEqual(parseNaturalIntent("现在大盘怎么样？"), { type: "index" });
  assert.deepEqual(parseNaturalIntent("帮我查一下大盘"), { type: "index" });
});

test("recognizes help aliases", () => {
  assert.deepEqual(parseNaturalIntent("帮助"), { type: "help" });
  assert.deepEqual(parseNaturalIntent("怎么用"), { type: "help" });
});

test("recognizes deterministic market workflow aliases", () => {
  assert.deepEqual(parseNaturalIntent("K线 M4A1次时代久经沙场"), { type: "kline", query: "M4A1次时代久经沙场" });
  assert.deepEqual(parseNaturalIntent("详情 红线"), { type: "detail", query: "红线" });
  assert.deepEqual(parseNaturalIntent("存世量 巨龙传说"), { type: "supply", query: "巨龙传说" });
  assert.deepEqual(parseNaturalIntent("箱子ROI"), { type: "case" });
  assert.deepEqual(parseNaturalIntent("箱子收益"), { type: "case" });
  assert.deepEqual(parseNaturalIntent("收藏品"), { type: "collections" });
  assert.deepEqual(parseNaturalIntent("库存趋势"), { type: "trend" });
  assert.deepEqual(parseNaturalIntent("挂刀行情"), { type: "exchange" });
  assert.deepEqual(parseNaturalIntent("搬砖机会"), { type: "exchange" });
  assert.deepEqual(parseNaturalIntent("监控任务 123"), { type: "inventory", taskId: 123 });
  assert.deepEqual(parseNaturalIntent("分析数据 AK红线久经沙场"), { type: "snapshot", query: "AK红线久经沙场" });
});

test("routes simple market keywords and complex analysis phrases deterministically", () => {
  assert.deepEqual(parseNaturalIntent("今日行情"), { type: "index" });
  assert.deepEqual(parseNaturalIntent("帮我分析 USP次时代略有磨损"), { type: "snapshot", query: "USP次时代略有磨损" });
  assert.deepEqual(parseNaturalIntent("USP次时代后续走势怎么样"), { type: "snapshot", query: "USP次时代" });
  assert.deepEqual(parseNaturalIntent("建议买 AK红线久经沙场吗"), { type: "snapshot", query: "AK红线久经沙场" });
  assert.deepEqual(parseNaturalIntent("大盘后续走势怎么样"), { type: "index" });
});

test("normalizes compact item queries and common query wording", () => {
  assert.deepEqual(parseNaturalIntent("USP次时代"), { type: "item", query: "USP次时代" });
  assert.deepEqual(parseNaturalIntent("帮我查一下 AK-47 红线 久经沙场 的价格"), {
    type: "item",
    query: "AK-47 红线 久经沙场",
  });
});

test("does not reinterpret slash commands or invalid short input", () => {
  assert.equal(parseNaturalIntent("/index"), null);
  assert.equal(parseNaturalIntent(""), null);
  assert.equal(parseNaturalIntent("刀"), null);
});

test("splits compact mixed-language text with specific trailing terms first", () => {
  assert.deepEqual(splitSearchTerms("USP次时代"), ["次时代", "USP"]);
  assert.deepEqual(splitSearchTerms("M4A1 | 次时代 (久经沙场)"), ["久经沙场", "次时代", "M4A1"]);
});
