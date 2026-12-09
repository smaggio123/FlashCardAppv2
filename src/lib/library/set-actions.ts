"use server";

import { requireUser } from "@/lib/auth/session";
import { NotFoundError } from "@/lib/db/errors";
import { deleteSet, moveSet, renameSet } from "@/lib/db/sets";
import { formText, type ActionResult, type NameFormState } from "./form-state";
import { refreshLibrary } from "./refresh";
import { setTitleSchema } from "./schemas";

// Also covers another user's set or folder: the data layer treats those
// exactly like missing ones.
const GONE = "This set or folder no longer exists.";

export async function renameSetAction(
  _previous: NameFormState,
  formData: FormData,
): Promise<NameFormState> {
  const user = await requireUser("/library");
  const setId = formText(formData, "id");
  const name = formText(formData, "name");
  const parsed = setTitleSchema.safeParse(name);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message, name };
  }

  try {
    await renameSet(user.id, setId, parsed.data);
  } catch (error) {
    if (error instanceof NotFoundError) return { ok: false, error: GONE, name };
    throw error;
  }
  refreshLibrary();
  return { ok: true, id: setId };
}

/** Moves a set into another of the user's folders. */
export async function moveSetAction(
  setId: string,
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const user = await requireUser("/library");
  const folderId = formText(formData, "folderId");
  if (!folderId) return { error: "Choose a folder." };

  try {
    await moveSet(user.id, setId, folderId);
  } catch (error) {
    if (error instanceof NotFoundError) return { error: GONE };
    throw error;
  }
  refreshLibrary();
}

/** Deletes the set and, by cascade, its pairs. */
export async function deleteSetAction(setId: string): Promise<ActionResult> {
  const user = await requireUser("/library");
  try {
    await deleteSet(user.id, setId);
  } catch (error) {
    if (error instanceof NotFoundError) return { error: GONE };
    throw error;
  }
  refreshLibrary();
}
