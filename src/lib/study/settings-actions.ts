"use server";

import { getCurrentUser } from "@/lib/auth/session";
import { setCopyAreaSeconds } from "@/lib/db/users";
import { logFailure } from "@/lib/failure";
import { clampSeconds } from "./copy-area";

/**
 * Remembers the Copy Area countdown length on the account. Runs in the
 * background and refreshes nothing, so the round under way isn't disturbed.
 */
export async function saveCopyAreaSecondsAction(seconds: number) {
  const user = await getCurrentUser();
  if (!user || typeof seconds !== "number") return;
  try {
    await setCopyAreaSeconds(user.id, clampSeconds(seconds));
  } catch (error) {
    logFailure("saveCopyAreaSeconds", error);
  }
}
