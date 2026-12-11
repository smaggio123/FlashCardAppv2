import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "./client";
import { NotFoundError } from "./errors";
import { createFolder, listFolders } from "./folders";
import {
  copySet,
  createSet,
  getSet,
  getViewableSet,
  isShared,
  listSets,
  setVisibility,
} from "./sets";

let alice: string;
let bob: string;
let aliceSet: string;

async function createUser(name: string) {
  const user = await db.user.create({
    data: {
      email: `${name}-${randomUUID()}@test.local`,
      name,
      passwordHash: "not-a-real-hash",
    },
  });
  return user.id;
}

beforeEach(async () => {
  alice = await createUser("alice");
  bob = await createUser("bob");
  const folder = await createFolder(alice, { name: "Alice's folder" });
  aliceSet = (
    await createSet(alice, folder.id, {
      title: "Alice's set",
      pairs: [
        { term: "one", definition: "uno", matchCase: true },
        { term: "two", definition: "dos" },
      ],
    })
  ).id;
});

describe("a private set (the default)", () => {
  it("is only visible to its owner", async () => {
    expect(await getViewableSet(alice, aliceSet)).toMatchObject({
      isPublic: false,
      isOwner: true,
      folder: { name: "Alice's folder" },
    });
    expect(await getViewableSet(bob, aliceSet)).toBeNull();
    expect(await getViewableSet(null, aliceSet)).toBeNull();
    await expect(copySet(bob, aliceSet)).rejects.toThrow(NotFoundError);
  });

  it("can only be made public by its owner", async () => {
    await expect(setVisibility(bob, aliceSet, true)).rejects.toThrow(
      NotFoundError,
    );
    expect(await getViewableSet(null, aliceSet)).toBeNull();
  });
});

const tokenOf = async (setId: string) =>
  (await getViewableSet(alice, setId))!.shareToken!;

describe("a public set", () => {
  let token: string;
  beforeEach(async () => {
    await setVisibility(alice, aliceSet, true);
    token = await tokenOf(aliceSet);
  });

  it("is reached by its link, not by its ID", async () => {
    expect(token).toMatch(/^[0-9a-f]{32}$/);
    for (const viewer of [bob, null]) {
      expect(await getViewableSet(viewer, aliceSet)).toBeNull();
      expect(await getViewableSet(viewer, token)).toMatchObject({
        key: token,
        shareToken: null,
      });
    }
    expect(await isShared(token)).toBe(true);
  });

  it("keeps its link while public, and gets a new one next time", async () => {
    await setVisibility(alice, aliceSet, true);
    expect(await tokenOf(aliceSet)).toBe(token);

    await setVisibility(alice, aliceSet, false);
    expect(await isShared(token)).toBe(false);
    await setVisibility(alice, aliceSet, true);
    expect(await tokenOf(aliceSet)).not.toBe(token);
    expect(await getViewableSet(null, token)).toBeNull();
  });

  it("is visible to others, without the owner's folder", async () => {
    for (const viewer of [bob, null]) {
      const set = await getViewableSet(viewer, token);
      expect(set).toMatchObject({ isOwner: false, folder: null });
      expect(set!.pairs).toHaveLength(2);
    }
    // Still not theirs: it's not in their data.
    expect(await getSet(bob, aliceSet)).toBeNull();
    expect(await listSets(bob)).toEqual([]);
  });

  it("doesn't count as edited when its visibility changes", async () => {
    const before = (await getSet(alice, aliceSet))!.updatedAt;
    await setVisibility(alice, aliceSet, false);
    expect((await getSet(alice, aliceSet))!.updatedAt).toEqual(before);
    expect(await getViewableSet(null, token)).toBeNull();
  });

  it("can be saved as the viewer's own private copy", async () => {
    const copy = await copySet(bob, token);
    const saved = await getViewableSet(bob, copy.id);
    expect(saved).toMatchObject({
      title: "Alice's set",
      isPublic: false,
      isOwner: true,
    });
    expect(saved!.pairs.map((p) => [p.term, p.matchCase])).toEqual([
      ["one", true],
      ["two", false],
    ]);
    // Made a folder for Bob, who had none.
    expect((await listFolders(bob)).map((f) => f.name)).toEqual(["My sets"]);
    // The copy is separate: Alice can't see it.
    expect(await getViewableSet(alice, copy.id)).toBeNull();
  });

  it("can be copied under another title, into a chosen folder", async () => {
    const folder = await createFolder(bob, { name: "Bob's folder" });
    const copy = await copySet(bob, token, {
      title: "Mine now",
      folderId: folder.id,
    });
    expect(await getViewableSet(bob, copy.id)).toMatchObject({
      title: "Mine now",
      folder: { name: "Bob's folder" },
    });
    const alices = (await listFolders(alice))[0];
    await expect(copySet(bob, token, { folderId: alices.id })).rejects.toThrow(
      NotFoundError,
    );
  });
});
