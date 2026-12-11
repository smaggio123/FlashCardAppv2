import { describe, expect, it } from "vitest";
import { clientAddress, createRateLimiter } from "./rate-limit";

const limit = { max: 3, windowMs: 1000 };

describe("createRateLimiter", () => {
  it("refuses after the limit, until the window passes", () => {
    const limiter = createRateLimiter();
    for (const now of [0, 10, 20]) {
      expect(limiter.take([["a", limit]], now)).toBe(true);
    }
    expect(limiter.take([["a", limit]], 30)).toBe(false);
    expect(limiter.take([["a", limit]], 999)).toBe(false);
    // The first attempt has aged out; refusals weren't counted.
    expect(limiter.take([["a", limit]], 1001)).toBe(true);
    expect(limiter.take([["b", limit]], 30)).toBe(true);
  });

  it("refuses if any key is full, counting none", () => {
    const limiter = createRateLimiter();
    const one = { max: 1, windowMs: 1000 };
    expect(limiter.take([["a", one]], 0)).toBe(true);
    expect(
      limiter.take(
        [
          ["b", one],
          ["a", one],
        ],
        1,
      ),
    ).toBe(false);
    expect(limiter.take([["b", one]], 2)).toBe(true);
  });

  it("can forget a key, or take one attempt back", () => {
    const limiter = createRateLimiter();
    const one = { max: 1, windowMs: 1000 };
    limiter.take([["a", one]], 0);
    limiter.reset("a");
    expect(limiter.take([["a", one]], 1)).toBe(true);
    limiter.refund("a");
    expect(limiter.take([["a", one]], 2)).toBe(true);
  });
});

describe("clientAddress", () => {
  it("is the entry the nearest proxy added", () => {
    const headers = new Headers({ "x-forwarded-for": "1.1.1.1, 2.2.2.2" });
    expect(clientAddress(headers)).toBe("2.2.2.2");
    expect(clientAddress(new Headers())).toBe("unknown");
  });
});
