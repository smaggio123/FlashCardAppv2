import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";

/**
 * Renders nothing, but sends signed-in users to `to`. Put it inside
 * <Suspense> so the rest of the page can still be prerendered.
 */
export async function RedirectIfSignedIn({ to }: { to: string }) {
  if (await getCurrentUser()) redirect(to);
  return null;
}
