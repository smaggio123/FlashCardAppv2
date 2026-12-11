/**
 * Slows down password guessing: counts attempts per key (an email, an
 * address) in a sliding window and refuses once there are too many. Time is
 * passed in, so this is easy to test. The counts live in this server's
 * memory, so they reset when it restarts, and each server of several would
 * count on its own.
 */
export type Limit = { max: number; windowMs: number };

/** Most keys remembered; beyond it the oldest are forgotten. */
const MAX_KEYS = 10_000;

export function createRateLimiter() {
  const attempts = new Map<string, number[]>();

  const recent = (key: string, { windowMs }: Limit, now: number) =>
    (attempts.get(key) ?? []).filter((time) => time > now - windowMs);

  return {
    /**
     * Counts an attempt against every key, unless one of them is already at
     * its limit: then nothing is counted and it returns false. Counting
     * before the password is checked means a burst can't slip through.
     */
    take(keys: [string, Limit][], now = Date.now()) {
      if (
        keys.some(([key, limit]) => recent(key, limit, now).length >= limit.max)
      ) {
        return false;
      }
      for (const [key, limit] of keys) {
        const times = [...recent(key, limit, now), now];
        attempts.delete(key);
        attempts.set(key, times);
      }
      for (const key of attempts.keys()) {
        if (attempts.size <= MAX_KEYS) break;
        attempts.delete(key);
      }
      return true;
    },
    /** Forgets a key's attempts (after a success). */
    reset(key: string) {
      attempts.delete(key);
    },
    /** Takes back one attempt that turned out fine. */
    refund(key: string) {
      attempts.get(key)?.pop();
    },
  };
}

// One per server process, kept across hot reloads in development.
const globalForLimiter = globalThis as unknown as {
  rateLimiter?: ReturnType<typeof createRateLimiter>;
};
export const rateLimiter = (globalForLimiter.rateLimiter ??=
  createRateLimiter());

const WINDOW_MS = 15 * 60 * 1000;
export const LIMITS = {
  /** Failed logins for one email from one address. */
  loginPair: { max: 5, windowMs: WINDOW_MS },
  /** Failed logins for one email from anywhere. */
  loginEmail: { max: 20, windowMs: WINDOW_MS },
  /** Failed logins from one address, over every email. */
  loginAddress: { max: 100, windowMs: WINDOW_MS },
  /** Failed sign-ups from one address. */
  signUpAddress: { max: 20, windowMs: WINDOW_MS },
  /** Wrong current passwords on the account page. */
  password: { max: 5, windowMs: WINDOW_MS },
} satisfies Record<string, Limit>;

export const TOO_MANY = "Too many attempts. Wait 15 minutes and try again.";

/**
 * The address a request came from: the last entry of x-forwarded-for, which
 * the proxy in front of the app adds (earlier ones can be made up).
 */
export function clientAddress(headers: Headers) {
  return headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";
}
