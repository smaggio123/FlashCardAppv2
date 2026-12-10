import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db } from "./client";
import { NotFoundError } from "./errors";
import {
  createFolder,
  deleteFolder,
  getFolder,
  listFolders,
  renameFolder,
} from "./folders";
import { addPair, deletePair, replacePairs, updatePair } from "./pairs";
import {
  createSet,
  deleteSet,
  getSet,
  listSets,
  moveSet,
  renameSet,
  updateSet,
} from "./sets";

// Alice owns a folder, a set and two pairs. Bob owns an empty folder and
// tries to reach Alice's data through every function.
let alice: string;
let bob: string;
let aliceFolder: string;
let aliceSet: string;
let alicePair: string;
let bobFolder: string;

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

  aliceFolder = (await createFolder(alice, { name: "Alice's folder" })).id;
  aliceSet = (
    await createSet(alice, aliceFolder, {
      title: "Alice's set",
      pairs: [
        { term: "one", definition: "uno" },
        { term: "two", definition: "dos" },
      ],
    })
  ).id;
  alicePair = (await getSet(alice, aliceSet))!.pairs[0].id;
  bobFolder = (await createFolder(bob, { name: "Bob's folder" })).id;
});

afterAll(async () => {
  await db.$disconnect();
});

/** Alice's data as she sees it, to check Bob's attempts changed nothing. */
async function aliceSnapshot() {
  return {
    folder: await getFolder(alice, aliceFolder),
    set: await getSet(alice, aliceSet),
  };
}

describe("folders", () => {
  it("owner can read, rename and delete their folder", async () => {
    expect((await getFolder(alice, aliceFolder))?.name).toBe("Alice's folder");
    expect((await listFolders(alice)).map((f) => f.id)).toEqual([aliceFolder]);

    await renameFolder(alice, aliceFolder, "Renamed");
    expect((await getFolder(alice, aliceFolder))?.name).toBe("Renamed");

    await deleteFolder(alice, aliceFolder, { [aliceSet]: null });
    expect(await getFolder(alice, aliceFolder)).toBeNull();
    // Cascade removes the set too.
    expect(await getSet(alice, aliceSet)).toBeNull();
  });

  it("another user cannot read the folder", async () => {
    expect(await getFolder(bob, aliceFolder)).toBeNull();
    expect((await listFolders(bob)).map((f) => f.id)).toEqual([bobFolder]);
  });

  it("another user cannot rename or delete the folder", async () => {
    const before = await aliceSnapshot();

    await expect(renameFolder(bob, aliceFolder, "Hacked")).rejects.toThrow(
      NotFoundError,
    );
    await expect(
      deleteFolder(bob, aliceFolder, { [aliceSet]: null }),
    ).rejects.toThrow(NotFoundError);

    expect(await aliceSnapshot()).toEqual(before);
  });

  it("another user cannot create a set in the folder", async () => {
    await expect(
      createSet(bob, aliceFolder, { title: "Planted" }),
    ).rejects.toThrow(NotFoundError);
    expect((await getFolder(alice, aliceFolder))?.sets).toHaveLength(1);
  });
});

describe("sets", () => {
  it("owner can read, rename, move and delete their set", async () => {
    const set = await getSet(alice, aliceSet);
    expect(set?.title).toBe("Alice's set");
    expect(set?.pairs.map((p) => p.term)).toEqual(["one", "two"]);
    expect((await listSets(alice)).map((s) => s.id)).toEqual([aliceSet]);

    await renameSet(alice, aliceSet, "Renamed");
    const otherFolder = (await createFolder(alice, { name: "Other" })).id;
    await moveSet(alice, aliceSet, otherFolder);
    const moved = await getSet(alice, aliceSet);
    expect(moved?.title).toBe("Renamed");
    expect(moved?.folder.id).toBe(otherFolder);

    await deleteSet(alice, aliceSet);
    expect(await getSet(alice, aliceSet)).toBeNull();
  });

  it("another user cannot read the set", async () => {
    expect(await getSet(bob, aliceSet)).toBeNull();
    expect(await listSets(bob)).toEqual([]);
  });

  it("another user cannot rename, move or delete the set", async () => {
    const before = await aliceSnapshot();

    await expect(renameSet(bob, aliceSet, "Hacked")).rejects.toThrow(
      NotFoundError,
    );
    await expect(moveSet(bob, aliceSet, bobFolder)).rejects.toThrow(
      NotFoundError,
    );
    await expect(deleteSet(bob, aliceSet)).rejects.toThrow(NotFoundError);

    expect(await aliceSnapshot()).toEqual(before);
  });

  it("owner cannot move their set into another user's folder", async () => {
    await expect(moveSet(alice, aliceSet, bobFolder)).rejects.toThrow(
      NotFoundError,
    );
    expect((await getSet(alice, aliceSet))?.folder.id).toBe(aliceFolder);
    expect((await getFolder(bob, bobFolder))?.sets).toEqual([]);
  });
});

describe("updateSet (the set editor's save)", () => {
  it("replaces title, folder and pairs in order", async () => {
    const otherFolder = (await createFolder(alice, { name: "Other" })).id;
    await updateSet(alice, aliceSet, {
      title: "Renamed",
      folderId: otherFolder,
      pairs: [
        { term: "three", definition: "tres" },
        { term: "one", definition: "uno" },
        { term: "four", definition: "cuatro" },
      ],
    });

    const set = await getSet(alice, aliceSet);
    expect(set?.title).toBe("Renamed");
    expect(set?.folder.id).toBe(otherFolder);
    expect(
      set?.pairs.map(({ term, definition, position }) => ({
        term,
        definition,
        position,
      })),
    ).toEqual([
      { term: "three", definition: "tres", position: 0 },
      { term: "one", definition: "uno", position: 1 },
      { term: "four", definition: "cuatro", position: 2 },
    ]);
  });

  it("keeps the ids of pairs that stay, even edited or moved", async () => {
    const before = (await getSet(alice, aliceSet))!.pairs;
    const [one, two] = before;
    await updateSet(alice, aliceSet, {
      title: "Alice's set",
      folderId: aliceFolder,
      pairs: [
        { id: two.id, term: "two", definition: "zwei" },
        { term: "new", definition: "nuevo" },
        { id: one.id, term: "one", definition: one.definition },
      ],
    });

    const after = (await getSet(alice, aliceSet))!.pairs;
    expect(after.map((pair) => pair.term)).toEqual(["two", "new", "one"]);
    expect(after.map((pair) => pair.position)).toEqual([0, 1, 2]);
    expect(after[0]).toMatchObject({ id: two.id, definition: "zwei" });
    expect(after[2].id).toBe(one.id);
    expect([one.id, two.id]).not.toContain(after[1].id);
  });

  it("deletes dropped pairs and never touches another set's pair", async () => {
    const other = await createSet(bob, bobFolder, {
      title: "Bob's set",
      pairs: [{ term: "bob", definition: "roberto" }],
    });
    const [bobPair] = (await getSet(bob, other.id))!.pairs;

    // Bob's pair id, and the same id twice, count as new pairs.
    const [kept] = (await getSet(alice, aliceSet))!.pairs;
    await updateSet(alice, aliceSet, {
      title: "Alice's set",
      folderId: aliceFolder,
      pairs: [
        { id: bobPair.id, term: "stolen", definition: "x" },
        { id: kept.id, term: "first", definition: "x" },
        { id: kept.id, term: "second", definition: "x" },
      ],
    });

    const after = (await getSet(alice, aliceSet))!.pairs;
    expect(after.map((pair) => pair.term)).toEqual([
      "stolen",
      "first",
      "second",
    ]);
    expect(after[1].id).toBe(kept.id);
    expect(after[0].id).not.toBe(bobPair.id);
    expect(after[2].id).not.toBe(kept.id);
    expect((await getSet(bob, other.id))!.pairs).toEqual([bobPair]);
  });

  it("another user cannot save over the set", async () => {
    const save = updateSet(bob, aliceSet, {
      title: "Bob was here",
      folderId: bobFolder,
      pairs: [{ term: "x", definition: "y" }],
    });
    await expect(save).rejects.toThrow(NotFoundError);
    await expect(save).rejects.toMatchObject({ what: "Set" });

    const set = await getSet(alice, aliceSet);
    expect(set?.title).toBe("Alice's set");
    expect(set?.pairs.map((pair) => pair.term)).toEqual(["one", "two"]);
  });

  it("owner cannot save their set into another user's folder", async () => {
    const save = updateSet(alice, aliceSet, {
      title: "Moved?",
      folderId: bobFolder,
      pairs: [],
    });
    await expect(save).rejects.toMatchObject({ what: "Folder" });

    // Nothing changed: the transaction rolled back.
    const set = await getSet(alice, aliceSet);
    expect(set?.title).toBe("Alice's set");
    expect(set?.folder.id).toBe(aliceFolder);
    expect(set?.pairs).toHaveLength(2);
  });
});

describe("pairs", () => {
  it("owner can replace, add, update and delete pairs", async () => {
    await replacePairs(alice, aliceSet, [
      { term: "b", definition: "2" },
      { term: "a", definition: "1" },
    ]);
    const added = await addPair(alice, aliceSet, {
      term: "c",
      definition: "3",
    });
    expect(added.position).toBe(2);

    let pairs = (await getSet(alice, aliceSet))!.pairs;
    expect(pairs.map((p) => [p.term, p.position])).toEqual([
      ["b", 0],
      ["a", 1],
      ["c", 2],
    ]);

    await updatePair(alice, pairs[0].id, { definition: "two" });
    await deletePair(alice, pairs[1].id);
    pairs = (await getSet(alice, aliceSet))!.pairs;
    expect(pairs.map((p) => [p.term, p.definition])).toEqual([
      ["b", "two"],
      ["c", "3"],
    ]);
  });

  it("another user cannot change the set's pairs", async () => {
    const before = await aliceSnapshot();

    await expect(
      replacePairs(bob, aliceSet, [{ term: "x", definition: "y" }]),
    ).rejects.toThrow(NotFoundError);
    await expect(
      addPair(bob, aliceSet, { term: "x", definition: "y" }),
    ).rejects.toThrow(NotFoundError);
    await expect(
      updatePair(bob, alicePair, { term: "Hacked" }),
    ).rejects.toThrow(NotFoundError);
    await expect(deletePair(bob, alicePair)).rejects.toThrow(NotFoundError);

    expect(await aliceSnapshot()).toEqual(before);
  });
});

describe("missing records", () => {
  it("behave the same as another user's records", async () => {
    const missing = "does-not-exist";
    expect(await getFolder(alice, missing)).toBeNull();
    expect(await getSet(alice, missing)).toBeNull();
    await expect(renameFolder(alice, missing, "x")).rejects.toThrow(
      NotFoundError,
    );
    await expect(deleteSet(alice, missing)).rejects.toThrow(NotFoundError);
    await expect(deletePair(alice, missing)).rejects.toThrow(NotFoundError);
  });
});
