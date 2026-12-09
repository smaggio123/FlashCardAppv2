import "server-only";
import { revalidatePath } from "next/cache";

/**
 * Folder and set changes show up on every library page (sidebar counts, set
 * lists) and on the set pages under /sets. Every page here is per-user and
 * uncached, so refreshing from the root layout is cheap and catches them
 * all, including pages Next keeps hidden for quick back-navigation. The
 * client gets the new data in the action's response, without a page reload.
 */
export function refreshLibrary() {
  revalidatePath("/", "layout");
}
