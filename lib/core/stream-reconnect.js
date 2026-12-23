const BASE_MS = 5000;
const MAX_MS = 60000;

/**
 * Delay before reconnect number `failures` (0 = first retry): 5 s, 10 s, 20 s,
 * 40 s, then 60 s, with up to 25% jitter so many tabs do not retry together.
 */
export function nextRetryDelay(failures, random = Math.random) {
  const base = Math.min(MAX_MS, BASE_MS * 2 ** failures);
  return Math.round(base * (1 + random() * 0.25));
}

/**
 * Backoff scheduler for a stream's reconnects. A hidden tab waits until it is
 * visible again, then connects at once. Call `reset()` after a good connection
 * and `cancel()` on cleanup.
 */
export function createReconnector(connect) {
  let failures = 0;
  let timer = null;
  let onVisible = null;

  const clearVisible = () => {
    if (onVisible) document.removeEventListener("visibilitychange", onVisible);
    onVisible = null;
  };

  return {
    schedule() {
      clearTimeout(timer);
      clearVisible();
      timer = setTimeout(() => {
        if (!document.hidden) return connect();

        onVisible = () => {
          if (document.hidden) return;
          clearVisible();
          connect();
        };
        document.addEventListener("visibilitychange", onVisible);
      }, nextRetryDelay(failures++));
    },
    reset() {
      failures = 0;
    },
    cancel() {
      clearTimeout(timer);
      clearVisible();
    },
  };
}
