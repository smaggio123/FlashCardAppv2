"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { NotFoundError } from "@/lib/db/errors";
import { createFolder, deleteFolder, renameFolder } from "@/lib/db/folders";
import { folderNameSchema } from "./schemas";

/**
 * Result of a folder form. `error` is shown under the name field; `name`
 * refills it. On success the caller closes its dialog.
 */
export type FolderFormState =
  | { ok: true; folderId: string }
  | { ok: false; error: string; name: string }
  | undefined;

function text(formData: FormData, field: string) {
  const value = formData.get(field);
  return typeof value === "string" ? value : "";
}

// Folder changes show up in the sidebar on every library page, so refresh
// the whole /library layout, not just the current page.
function refreshLibrary() {
  revalidatePath("/library", "layout");
}

export async function createFolderAction(
  _previous: FolderFormState,
  formData: FormData,
): Promise<FolderFormState> {
  // Server actions are public endpoints: always re-check the session here
  // rather than trusting that the page that rendered the form did.
  const user = await requireUser("/library");
  const name = text(formData, "name");
  const parsed = folderNameSchema.safeParse(name);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message, name };
  }

  const folder = await createFolder(user.id, { name: parsed.data });
  refreshLibrary();
  return { ok: true, folderId: folder.id };
}

export async function renameFolderAction(
  _previous: FolderFormState,
  formData: FormData,
): Promise<FolderFormState> {
  const user = await requireUser("/library");
  const folderId = text(formData, "folderId");
  const name = text(formData, "name");
  const parsed = folderNameSchema.safeParse(name);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0].message, name };
  }

  try {
    await renameFolder(user.id, folderId, parsed.data);
  } catch (error) {
    if (error instanceof NotFoundError) {
      return { ok: false, error: "This folder no longer exists.", name };
    }
    throw error;
  }
  refreshLibrary();
  return { ok: true, folderId };
}

/** Deletes the folder with its sets and pairs, then goes back to All sets. */
export async function deleteFolderAction(
  folderId: string,
): Promise<{ error: string } | undefined> {
  const user = await requireUser("/library");
  try {
    await deleteFolder(user.id, folderId);
  } catch (error) {
    if (error instanceof NotFoundError) {
      return { error: "This folder no longer exists." };
    }
    throw error;
  }
  refreshLibrary();
  redirect("/library");
}
