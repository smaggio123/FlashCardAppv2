"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import {
  DefaultFolderError,
  DuplicateNameError,
  NotFoundError,
} from "@/lib/db/errors";
import { createFolder, deleteFolder, renameFolder } from "@/lib/db/folders";
import { TRY_AGAIN, logFailure } from "@/lib/failure";
import { formText, type ActionResult, type NameFormState } from "./form-state";
import { refreshLibrary } from "./refresh";
import { folderNameSchema } from "./schemas";

const GONE = "This folder no longer exists.";
const TAKEN = "You already have a folder with this name.";

export async function createFolderAction(
  _previous: NameFormState,
  formData: FormData,
): Promise<NameFormState> {
  // Server actions are public endpoints: always re-check the session here
  // rather than trusting that the page that rendered the form did.
  const user = await requireUser("/library");
  const name = formText(formData, "name");
  const parsed = folderNameSchema.safeParse(name);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message, name };
  }

  let folder: Awaited<ReturnType<typeof createFolder>>;
  try {
    folder = await createFolder(user.id, { name: parsed.data });
  } catch (error) {
    if (error instanceof DuplicateNameError) {
      return { ok: false, error: TAKEN, name };
    }
    logFailure("createFolder", error);
    return { ok: false, error: TRY_AGAIN, name };
  }
  refreshLibrary();
  return { ok: true, id: folder.id };
}

export async function renameFolderAction(
  _previous: NameFormState,
  formData: FormData,
): Promise<NameFormState> {
  const user = await requireUser("/library");
  const folderId = formText(formData, "id");
  const name = formText(formData, "name");
  const parsed = folderNameSchema.safeParse(name);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message, name };
  }

  try {
    await renameFolder(user.id, folderId, parsed.data);
  } catch (error) {
    if (error instanceof NotFoundError) return { ok: false, error: GONE, name };
    if (error instanceof DuplicateNameError) {
      return { ok: false, error: TAKEN, name };
    }
    logFailure("renameFolder", error);
    return { ok: false, error: TRY_AGAIN, name };
  }
  refreshLibrary();
  return { ok: true, id: folderId };
}

/**
 * Deletes the folder with its sets and pairs. With `leave`, then goes to All
 * sets (for when the deleted folder is the page being shown).
 */
export async function deleteFolderAction(
  folderId: string,
  leave: boolean,
): Promise<ActionResult> {
  const user = await requireUser("/library");
  try {
    await deleteFolder(user.id, folderId);
  } catch (error) {
    if (error instanceof NotFoundError) return { error: GONE };
    if (error instanceof DefaultFolderError) {
      return { error: "This folder can't be deleted." };
    }
    logFailure("deleteFolder", error);
    return { error: TRY_AGAIN };
  }
  refreshLibrary();
  if (leave) redirect("/library");
}
