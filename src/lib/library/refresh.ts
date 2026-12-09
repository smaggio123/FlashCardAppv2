import "server-only";
import { revalidatePath } from "next/cache";

/**
 * Library changes show up in the sidebar counts and set lists on every
 * library page, so refresh the whole /library layout. The client gets the
 * new data in the action's response, without a page reload.
 */
export function refreshLibrary() {
  revalidatePath("/library", "layout");
}
