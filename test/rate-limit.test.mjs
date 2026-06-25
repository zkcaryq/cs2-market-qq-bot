import assert from "node:assert/strict";
import test from "node:test";

import { clearRateLimits, LocalRateLimitError, runRateLimited } from "../build/rate-limit.js";

test("serializes calls for the same limiter key", async () => {
  clearRateLimits();
  const starts = [];
  await Promise.all([
    runRateLimited("serial", 30, async () => starts.push(Date.now())),
    runRateLimited("serial", 30, async () => starts.push(Date.now())),
  ]);
  assert.equal(starts.length, 2);
  assert.ok(starts[1] - starts[0] >= 20);
});

test("rejects a queue delay beyond the configured maximum", async () => {
  clearRateLimits();
  const first = runRateLimited("bounded", 100, async () => "first");
  const second = runRateLimited("bounded", 100, async () => "second", 10);
  assert.equal(await first, "first");
  await assert.rejects(second, LocalRateLimitError);
});
