"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { markSetOpenedAction } from "@/lib/library/set-actions";

// The latest save that "All sets" hasn't caught up with. Revalidating from
// the action instead would also re-render the page being studied, which
// restarts a game under way.
let unseen: Promise<void> | null = null;

/**
 * Records a visit to a set. Done from the browser, not while rendering, so
 * only pages actually shown count (also when Next brings back a kept one).
 */
export function MarkOpened({ setId }: { setId: string }) {
  useEffect(() => {
    // Offline or similar: the order just isn't updated.
    unseen = markSetOpenedAction(setId).catch(() => {});
  }, [setId]);
  return null;
}

/**
 * On the library's set lists: reloads the list if a set was opened since it was fetched,
 * so Back doesn't show the old order from memory.
 */
export function RefreshAfterOpening() {
  const router = useRouter();
  useEffect(() => {
    const save = unseen;
    if (!save) return;
    unseen = null;
    void save.then(() => router.refresh());
  }, [router]);
  return null;
}
