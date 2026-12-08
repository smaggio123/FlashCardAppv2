import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";

export type CurrentUser = { id: string; email: string; name: string | null };

/**
 * The signed-in user, or null. Reads the session cookie, so with Cache
 * Components any component that calls this must sit inside <Suspense>.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !user.email) return null;
  return { id: user.id, email: user.email, name: user.name ?? null };
}

/** The signed-in user, or a redirect to the login page. */
export async function requireUser(callbackUrl: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?${new URLSearchParams({ callbackUrl })}`);
  }
  return user;
}
