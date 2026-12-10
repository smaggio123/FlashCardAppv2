import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "./client";
import { FolderChangedError, NotFoundError } from "./errors";
import { createFolder, deleteFolder, listFolders } from "./folders";
import { createSet } from "./sets";

let user: string;
let doomed: string;
let other: string;
let keep: string;
let drop: string;

async function createUser() {
  const row = await db.user.create({
    data: {
      email: `${randomUUID()}@test.local`,
      passwordHash: "not-a-real-hash",
    },
  });
  return row.id;
}

const titlesByFolder = async () =>
  Object.fromEntries(
    (await listFolders(user)).map((folder) => [
      folder.name,
      folder.sets.map((set) => set.title),
    ]),
  );
const untouched = { Doomed: ["Drop", "Keep"], Other: [] };

beforeEach(async () => {
  user = await createUser();
  doomed = (await createFolder(user, { name: "Doomed" })).id;
  other = (await createFolder(user, { name: "Other" })).id;
  keep = (await createSet(user, doomed, { title: "Keep" })).id;
  drop = (await createSet(user, doomed, { title: "Drop" })).id;
});

describe("deleteFolder", () => {
  it("moves the chosen sets and deletes the rest", async () => {
    await deleteFolder(user, doomed, { [keep]: other, [drop]: null });

    expect(await titlesByFolder()).toEqual({ Other: ["Keep"] });
    expect(await db.set.count({ where: { id: drop } })).toBe(0);
  });

  it("refuses when a set wasn't listed", async () => {
    await expect(deleteFolder(user, doomed, { [keep]: other })).rejects.toThrow(
      FolderChangedError,
    );
    expect(await titlesByFolder()).toEqual(untouched);
  });

  it("changes nothing if a target isn't the user's, or is the folder itself", async () => {
    const theirs = await createFolder(await createUser(), { name: "Theirs" });
    for (const target of [theirs.id, doomed]) {
      await expect(
        deleteFolder(user, doomed, { [keep]: other, [drop]: target }),
      ).rejects.toThrow(NotFoundError);
      expect(await titlesByFolder()).toEqual(untouched);
    }
  });
});
