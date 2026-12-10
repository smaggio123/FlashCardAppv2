import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NotFoundError } from "@/lib/db/errors";
import { TRY_AGAIN } from "@/lib/failure";

// The actions' database calls are replaced, so each can be made to fail.
const sets = vi.hoisted(() => ({
  createSet: vi.fn(),
  deleteSet: vi.fn(),
  moveSet: vi.fn(),
  renameSet: vi.fn(),
  updateSet: vi.fn(),
}));
const folders = vi.hoisted(() => ({
  createFolder: vi.fn(),
  deleteFolder: vi.fn(),
  renameFolder: vi.fn(),
}));
vi.mock("@/lib/db/sets", () => sets);
vi.mock("@/lib/db/folders", () => folders);
vi.mock("@/lib/auth/session", () => ({
  requireUser: async () => ({ id: "user-1", email: "a@b.c", name: null }),
}));
vi.mock("./refresh", () => ({ refreshLibrary: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirected to ${url}`);
  },
}));

import {
  createFolderAction,
  deleteFolderAction,
  renameFolderAction,
} from "./folder-actions";
import {
  createSetAction,
  deleteSetAction,
  moveSetAction,
  renameSetAction,
  updateSetAction,
} from "./set-actions";

const form = (fields: Record<string, string | string[]>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    for (const v of Array.isArray(value) ? value : [value]) data.append(key, v);
  }
  return data;
};
const setForm = form({
  title: "Spanish",
  folderId: "folder-1",
  term: ["hola"],
  definition: ["hello"],
});

const boom = new Error("database is down");

// A failing action says so in the server log; keep the test output quiet.
beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  for (const fn of [...Object.values(sets), ...Object.values(folders)]) {
    fn.mockReset();
  }
});
afterEach(() => vi.restoreAllMocks());

describe("when the database fails, actions answer instead of crashing", () => {
  it("saving a new or edited set", async () => {
    sets.createSet.mockRejectedValue(boom);
    sets.updateSet.mockRejectedValue(boom);
    expect(await createSetAction(undefined, setForm)).toEqual({
      errors: { form: TRY_AGAIN },
    });
    expect(await updateSetAction("set-1", undefined, setForm)).toEqual({
      errors: { form: TRY_AGAIN },
    });
    expect(console.error).toHaveBeenCalledWith("createSet failed:", boom);
  });

  it("renaming a set or folder keeps the typed name", async () => {
    sets.renameSet.mockRejectedValue(boom);
    folders.renameFolder.mockRejectedValue(boom);
    const data = form({ id: "x", name: "New name" });
    const expected = { ok: false, error: TRY_AGAIN, name: "New name" };
    expect(await renameSetAction(undefined, data)).toEqual(expected);
    expect(await renameFolderAction(undefined, data)).toEqual(expected);
  });

  it("creating a folder keeps the typed name", async () => {
    folders.createFolder.mockRejectedValue(boom);
    expect(
      await createFolderAction(undefined, form({ name: "History" })),
    ).toEqual({ ok: false, error: TRY_AGAIN, name: "History" });
  });

  it("moving and deleting", async () => {
    sets.moveSet.mockRejectedValue(boom);
    sets.deleteSet.mockRejectedValue(boom);
    folders.deleteFolder.mockRejectedValue(boom);
    expect(
      await moveSetAction("set-1", undefined, form({ folderId: "f" })),
    ).toEqual({ error: TRY_AGAIN });
    expect(await deleteSetAction("set-1")).toEqual({ error: TRY_AGAIN });
    expect(await deleteFolderAction("folder-1", true, {})).toEqual({
      error: TRY_AGAIN,
    });
  });
});

describe("missing records still get their own messages", () => {
  it("a deleted set or folder is reported as gone, not as a failure", async () => {
    sets.deleteSet.mockRejectedValue(new NotFoundError("Set"));
    folders.deleteFolder.mockRejectedValue(new NotFoundError("Folder"));
    sets.updateSet.mockRejectedValue(new NotFoundError("Set"));
    expect(await deleteSetAction("set-1")).toEqual({
      error: "This set or folder no longer exists.",
    });
    expect(await deleteFolderAction("folder-1", true, {})).toEqual({
      error: "This folder no longer exists.",
    });
    expect(await updateSetAction("set-1", undefined, setForm)).toEqual({
      errors: { form: "This set no longer exists. It may have been deleted." },
    });
    expect(console.error).not.toHaveBeenCalled();
  });
});

describe("success is unchanged", () => {
  it("deleting a set from its own page opens its folder", async () => {
    sets.deleteSet.mockResolvedValue({ folderId: "folder-9" });
    await expect(
      deleteSetAction("set-1", { thenOpenFolder: true }),
    ).rejects.toThrow("redirected to /library/folders/folder-9");
  });
});
