import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { clearCache, getCached } from "../build/cache.js";

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("fresh cache entries are reused and survive memory reset through disk", async () => {
  const cacheDir = await mkdtemp(join(tmpdir(), "qq-bot-cache-"));
  let loads = 0;
  try {
    const loader = async () => ({ success: true, value: ++loads });
    const first = await getCached("persistent-key", loader, { ttlMs: 5_000, staleMs: 5_000, persist: true, cacheDir });
    const second = await getCached("persistent-key", loader, { ttlMs: 5_000, staleMs: 5_000, persist: true, cacheDir });
    assert.equal(first.cached, false);
    assert.equal(second.cached, true);
    assert.equal(loads, 1);

    clearCache();
    const disk = await getCached("persistent-key", loader, { ttlMs: 5_000, staleMs: 5_000, persist: true, cacheDir });
    assert.equal(disk.cached, true);
    assert.equal(disk.value.value, 1);
    assert.equal(loads, 1);
  } finally {
    clearCache();
    await rm(cacheDir, { recursive: true, force: true });
  }
});

test("failed provider envelopes are not cached", async () => {
  clearCache();
  let loads = 0;
  const loader = async () => ({ success: false, errorMsg: `failure-${++loads}` });
  await getCached("failed-key", loader, { ttlMs: 10_000 });
  const second = await getCached("failed-key", loader, { ttlMs: 10_000 });
  assert.equal(loads, 2);
  assert.equal(second.value.errorMsg, "failure-2");
});

test("stale entries return immediately and refresh once in the background", async () => {
  clearCache();
  let loads = 0;
  const loader = async () => ({ success: true, value: ++loads });
  await getCached("stale-key", loader, { ttlMs: 30, staleMs: 1_000 });
  await delay(45);

  const [one, two] = await Promise.all([
    getCached("stale-key", loader, { ttlMs: 30, staleMs: 1_000 }),
    getCached("stale-key", loader, { ttlMs: 30, staleMs: 1_000 }),
  ]);
  assert.equal(one.stale, true);
  assert.equal(two.stale, true);
  assert.equal(one.value.value, 1);
  await delay(5);
  const refreshed = await getCached("stale-key", loader, { ttlMs: 30, staleMs: 1_000 });
  assert.equal(refreshed.value.value, 2);
  assert.equal(loads, 2);
});
