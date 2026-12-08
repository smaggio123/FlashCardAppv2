import "server-only";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";

export type CurrentUser = { id: string; email: string; name: string | null };

/**
 * The signed-in user, or null. Reads the session cookie, so with Cache
 * Components any component that calls this must sit inside <Suspense>.
 * Wrapped in React's cache() so several components on one page share a single
 * session lookup per request.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // Keep the session read out of every prerender. With Partial Prefetching,
  // Next prerenders pages ahead of navigation with the real cookies, and
  // Auth.js calls crypto.getRandomValues() (to make a CSRF token) on every
  // call, which Next forbids in a prerender. The read also hits the database,
  // so it belongs at request time anyway.
  await io();
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !user.email) return null;
  return { id: user.id, email: user.email, name: user.name ?? null };
});

/** The signed-in user, or a redirect to the login page. */
export async function requireUser(callbackUrl: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?${new URLSearchParams({ callbackUrl })}`);
  }
  return user;
}
