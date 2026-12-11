"use server";

import { redirect } from "next/navigation";
import { getCurrentUser, requireUser } from "@/lib/auth/session";
import { NotFoundError } from "@/lib/db/errors";
import { setAnswerChecks } from "@/lib/db/pairs";
import {
  copySet,
  isShared,
  createSet,
  deleteSet,
  markSetOpened,
  moveSet,
  renameSet,
  setVisibility,
  updateSet,
} from "@/lib/db/sets";
import { TRY_AGAIN, logFailure } from "@/lib/failure";
import { formText, type ActionResult, type NameFormState } from "./form-state";
import { refreshLibrary } from "./refresh";
import { setTitleSchema } from "./schemas";
import { parseSetForm, type SetFormErrors } from "./set-form";

// Also covers another user's set or folder: the data layer treats those
// exactly like missing ones.
const GONE = "This set or folder no longer exists.";

export type SetEditorState = { errors: SetFormErrors } | undefined;

/** Reads the set editor's fields: rows arrive as repeated term/definition. */
function readSetForm(formData: FormData) {
  const all = (field: string) =>
    formData
      .getAll(field)
      .map((value) => (typeof value === "string" ? value : ""));
  // Only ticked boxes are sent, so each one carries its row's key.
  const ticked = (field: string) => {
    const keys = new Set(all(field));
    return all("rowKey").map((key) => keys.has(key));
  };
  return {
    title: formText(formData, "title"),
    folderId: formText(formData, "folderId"),
    ids: all("pairId"),
    terms: all("term"),
    definitions: all("definition"),
    matchCase: ticked("matchCase"),
    matchAccents: ticked("matchAccents"),
  };
}

/** Saves a new set, then opens its overview page. */
export async function createSetAction(
  _previous: SetEditorState,
  formData: FormData,
): Promise<SetEditorState> {
  const user = await requireUser("/sets/new");
  const parsed = parseSetForm(readSetForm(formData));
  if (!parsed.ok) return { errors: parsed.errors };

  const { title, folderId, pairs } = parsed.data;
  let setId: string;
  try {
    ({ id: setId } = await createSet(user.id, folderId, { title, pairs }));
  } catch (error) {
    if (error instanceof NotFoundError) {
      return { errors: { folderId: "That folder no longer exists." } };
    }
    logFailure("createSet", error);
    return { errors: { form: TRY_AGAIN } };
  }
  refreshLibrary();
  redirect(`/sets/${setId}`);
}

/**
 * Saves an edited set (title, folder and the pairs in their on-screen
 * order), then opens its overview page. Bound to the set's ID by the editor.
 */
export async function updateSetAction(
  setId: string,
  _previous: SetEditorState,
  formData: FormData,
): Promise<SetEditorState> {
  const user = await requireUser(`/sets/${setId}/edit`);
  const parsed = parseSetForm(readSetForm(formData));
  if (!parsed.ok) return { errors: parsed.errors };

  try {
    await updateSet(user.id, setId, parsed.data);
  } catch (error) {
    if (error instanceof NotFoundError) {
      return {
        errors:
          error.what === "Folder"
            ? { folderId: "That folder no longer exists." }
            : { form: "This set no longer exists. It may have been deleted." },
      };
    }
    logFailure("updateSet", error);
    return { errors: { form: TRY_AGAIN } };
  }
  refreshLibrary();
  redirect(`/sets/${setId}`);
}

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
    logFailure("renameSet", error);
    return { ok: false, error: TRY_AGAIN, name };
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
    logFailure("moveSet", error);
    return { error: TRY_AGAIN };
  }
  refreshLibrary();
}

/** Ticks or unticks a case / accent check on the set page. */
export async function setAnswerCheckAction(
  setId: string,
  field: "matchCase" | "matchAccents",
  on: boolean,
  pairId?: string,
): Promise<ActionResult> {
  const user = await requireUser(`/sets/${setId}`);
  // Arguments come from the browser, so check them like form fields.
  if (
    (field !== "matchCase" && field !== "matchAccents") ||
    typeof on !== "boolean" ||
    (pairId !== undefined && typeof pairId !== "string")
  ) {
    return { error: TRY_AGAIN };
  }

  try {
    await setAnswerChecks(user.id, setId, { [field]: on }, pairId);
  } catch (error) {
    if (error instanceof NotFoundError) {
      return { error: "This term or set no longer exists." };
    }
    logFailure("setAnswerCheck", error);
    return { error: TRY_AGAIN };
  }
  refreshLibrary();
}

/**
 * Deletes the set and, by cascade, its pairs. From the library the list
 * just updates in place; from the set's own pages (`thenOpenFolder`) it
 * goes to the folder the set was in, since the current page is gone.
 */
export async function deleteSetAction(
  setId: string,
  options: { thenOpenFolder?: boolean } = {},
): Promise<ActionResult> {
  const user = await requireUser("/library");
  let folderId: string;
  try {
    ({ folderId } = await deleteSet(user.id, setId));
  } catch (error) {
    if (error instanceof NotFoundError) return { error: GONE };
    logFailure("deleteSet", error);
    return { error: TRY_AGAIN };
  }
  refreshLibrary();
  if (options.thenOpenFolder) redirect(`/library/folders/${folderId}`);
}

/**
 * Notes that a set was opened. Runs in the background from the set's pages,
 * so it never redirects or reports anything: a failure only affects ordering.
 */
export async function markSetOpenedAction(setId: string): Promise<void> {
  const user = await getCurrentUser();
  if (!user) return;
  try {
    await markSetOpened(user.id, setId);
  } catch (error) {
    logFailure("markSetOpened", error);
  }
}

/** Makes a set public (anyone with the link can view it) or private. */
export async function setVisibilityAction(
  setId: string,
  isPublic: boolean,
): Promise<ActionResult> {
  const user = await requireUser(`/sets/${setId}`);
  if (typeof isPublic !== "boolean") return { error: TRY_AGAIN };
  try {
    await setVisibility(user.id, setId, isPublic);
  } catch (error) {
    if (error instanceof NotFoundError) return { error: GONE };
    logFailure("setVisibility", error);
    return { error: TRY_AGAIN };
  }
  refreshLibrary();
}

/** Saves a viewable set as the user's own, then opens the copy. */
export async function copySetAction(
  key: string,
  title: string,
  folderId: string,
): Promise<ActionResult> {
  const user = await requireUser(`/sets/${key}`);
  const parsed = setTitleSchema.safeParse(title);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (typeof folderId !== "string") return { error: TRY_AGAIN };
  let copyId: string;
  try {
    ({ id: copyId } = await copySet(user.id, key, {
      title: parsed.data,
      folderId,
    }));
  } catch (error) {
    if (error instanceof NotFoundError) {
      return { error: "That set or folder is no longer available." };
    }
    logFailure("copySet", error);
    return { error: TRY_AGAIN };
  }
  refreshLibrary();
  redirect(`/sets/${copyId}`);
}

/** Whether a share link still works, for someone with the page open. */
export async function isStillSharedAction(token: string) {
  return typeof token === "string" && (await isShared(token));
}
