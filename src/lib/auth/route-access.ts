// Decides what the proxy does with a request. Kept free of Next.js imports
// so it can be unit-tested on its own.

/** Pages anyone can see. Everything else needs a session. */
const PUBLIC_PAGES = new Set(["/", "/login", "/signup"]);

/**
 * Path prefixes that are always public. /api/auth is Auth.js itself (sign-in,
 * sign-out, CSRF). Add /api/health here in step 8.4.
 */
const PUBLIC_PREFIXES = ["/api/auth/"];

/**
 * A set's page and its study modes: visitors may view public sets, so the
 * pages decide for themselves (a private set sends them to log in). Not the
 * create or edit pages.
 */
const VIEWABLE_PAGES = /^\/sets\/(?!new(?:\/|$))[^/]+(?:\/study\/[^/]+)?$/;

/**
 * Auth.js session cookie names: the plain one over http (local dev) and the
 * __Secure- one over https (production).
 */
export const SESSION_COOKIES = [
  "authjs.session-token",
  "__Secure-authjs.session-token",
];

export type Access =
  | { action: "allow" }
  | { action: "redirect"; location: string }
  | { action: "unauthorized" };

export function isPublicPath(pathname: string) {
  return (
    PUBLIC_PAGES.has(pathname) ||
    VIEWABLE_PAGES.test(pathname) ||
    PUBLIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
}

/**
 * An optimistic check: it only looks for a session cookie, without asking
 * the database whether the session is still valid. Pages and server actions
 * do the real check through the data-access layer, so a stale or made-up
 * cookie gets through here but nowhere further.
 */
export function decideAccess(
  url: { pathname: string; search: string },
  hasSessionCookie: boolean,
): Access {
  if (hasSessionCookie || isPublicPath(url.pathname)) {
    return { action: "allow" };
  }

  // API callers get a status code, not an HTML login page.
  if (url.pathname.startsWith("/api/")) return { action: "unauthorized" };

  const callbackUrl = url.pathname + url.search;
  return {
    action: "redirect",
    location: `/login?${new URLSearchParams({ callbackUrl })}`,
  };
}
