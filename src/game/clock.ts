let offset: number | null = null;
let fixed: number | null = null;

/**
 * Game time is server time. The browser estimates it from API responses, and `at` pins it so that an
 * action gives the same result here and when the server replays it.
 */
export const clock = {
  now(): number {
    return fixed ?? Date.now() + (offset ?? 0);
  },

  /** Responses always arrive late, so the largest offset seen is the best estimate and never runs ahead. */
  sync(serverNow: number): void {
    const o = serverNow - Date.now();
    if (offset === null || o > offset || offset - o > 2000) offset = o;
  },

  /** Runs synchronous code with time standing still at `t`. */
  at<T>(t: number, fn: () => T): T {
    const outer = fixed;
    fixed = t;
    try { return fn(); } finally { fixed = outer; }
  },
};
