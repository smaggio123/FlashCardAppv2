import "server-only";
import { notFound, redirect } from "next/navigation";
import { getViewableSet } from "@/lib/db/sets";
import { getCurrentUser } from "./session";

/**
 * The set for a page anyone may be able to see: the owner's, or a public
 * one. Someone not signed in who can't see it is sent to log in (it may be
 * theirs); anyone else gets "not found", the same as for a missing set.
 */
export async function requireViewableSet(setId: string, path: string) {
  const user = await getCurrentUser();
  const set = await getViewableSet(user?.id ?? null, setId);
  if (!set) {
    if (!user) redirect(`/login?${new URLSearchParams({ callbackUrl: path })}`);
    notFound();
  }
  return { user, set };
}
