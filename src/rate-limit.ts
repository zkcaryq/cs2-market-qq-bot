type RateLimitState = {
  nextAllowedAt: number;
  tail: Promise<void>;
  queued: number;
};

const states = new Map<string, RateLimitState>();

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

export class LocalRateLimitError extends Error {
  constructor(public readonly waitMs: number) {
    super(`请求过于频繁，本地限速队列预计等待 ${Math.ceil(waitMs / 1000)} 秒，请稍后再试。`);
    this.name = "LocalRateLimitError";
  }
}

export async function runRateLimited<T>(
  key: string,
  minIntervalMs: number,
  loader: () => Promise<T>,
  maxWaitMs = 10_000,
): Promise<T> {
  if (minIntervalMs <= 0) return loader();

  const state = states.get(key) ?? { nextAllowedAt: 0, tail: Promise.resolve(), queued: 0 };
  states.set(key, state);
  state.queued++;

  const task = state.tail.then(async () => {
    const waitMs = Math.max(0, state.nextAllowedAt - Date.now());
    if (waitMs > maxWaitMs) throw new LocalRateLimitError(waitMs);
    if (waitMs > 0) await sleep(waitMs);
    state.nextAllowedAt = Date.now() + minIntervalMs;
    return loader();
  });

  state.tail = task.then(
    () => undefined,
    () => undefined,
  ).finally(() => {
    state.queued = Math.max(0, state.queued - 1);
  });

  return task;
}

export function clearRateLimits() {
  states.clear();
}

export function getRateLimitStats() {
  return [...states.entries()].map(([key, state]) => ({
    key,
    nextAllowedAt: state.nextAllowedAt,
    queued: state.queued,
  }));
}
