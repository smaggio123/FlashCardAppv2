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

describe("a public set", () => {
  beforeEach(() => setVisibility(alice, aliceSet, true));

  it("is visible to others, without the owner's folder", async () => {
    for (const viewer of [bob, null]) {
      const set = await getViewableSet(viewer, aliceSet);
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
    expect(await getViewableSet(null, aliceSet)).toBeNull();
  });

  it("can be saved as the viewer's own private copy", async () => {
    const copy = await copySet(bob, aliceSet);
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
});
