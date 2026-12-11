import { describe, expect, it } from "vitest";
import { decideAccess, isPublicPath } from "./route-access";
import { safeCallbackUrl } from "./schemas";

const url = (pathname: string, search = "") => ({ pathname, search });

describe("decideAccess when logged out", () => {
  it.each(["/", "/login", "/signup", "/api/auth/session", "/api/auth/csrf"])(
    "allows the public path %s",
    (pathname) => {
      expect(decideAccess(url(pathname), false)).toEqual({ action: "allow" });
    },
  );

  it("redirects /library to login, remembering where the user was going", () => {
    expect(decideAccess(url("/library"), false)).toEqual({
      action: "redirect",
      location: "/login?callbackUrl=%2Flibrary",
    });
  });

  it("keeps the query string in the callback URL", () => {
    const access = decideAccess(url("/sets/abc/edit", "?round=2"), false);
    expect(access).toEqual({
      action: "redirect",
      location: "/login?callbackUrl=%2Fsets%2Fabc%2Fedit%3Fround%3D2",
    });
  });

  it("produces a callback URL the login page accepts", () => {
    const access = decideAccess(url("/library", "?q=french"), false);
    if (access.action !== "redirect") throw new Error("expected a redirect");
    const callbackUrl = new URL(access.location, "http://x").searchParams.get(
      "callbackUrl",
    );
    expect(safeCallbackUrl(callbackUrl)).toBe("/library?q=french");
  });

  it("answers non-auth API routes with 401 instead of a redirect", () => {
    expect(decideAccess(url("/api/sets"), false)).toEqual({
      action: "unauthorized",
    });
  });

  it("lets visitors reach a set's page and study modes, not its editor", () => {
    for (const path of ["/sets/abc", "/sets/abc/study/learn"]) {
      expect(decideAccess(url(path), false)).toEqual({ action: "allow" });
    }
    for (const path of [
      "/sets/new",
      "/sets/abc/edit",
      "/sets",
      "/sets/abc/study",
      "/sets/abc/study/learn/more",
    ]) {
      expect(decideAccess(url(path), false).action).toBe("redirect");
    }
  });

  it("doesn't treat look-alike paths as public", () => {
    for (const path of [
      "/login/extra",
      "/signups",
      "/api/authx",
      "/api/auth",
    ]) {
      expect(isPublicPath(path)).toBe(false);
      expect(decideAccess(url(path), false).action).not.toBe("allow");
    }
  });
});

describe("decideAccess with a session cookie", () => {
  it.each(["/library", "/sets/abc", "/api/sets", "/login", "/"])(
    "allows %s",
    (pathname) => {
      expect(decideAccess(url(pathname), true)).toEqual({ action: "allow" });
    },
  );
});
