import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { db } from "./client";
import { copySet, createSet, getViewableSet, setVisibility } from "./sets";
import { createUser, deleteUser, updatePassword } from "./users";

const newUser = () =>
  createUser({
    email: `${randomUUID()}@test.local`,
    name: "Someone",
    passwordHash: "not-a-real-hash",
  });

const addSession = (userId: string) =>
  db.session.create({
    data: {
      userId,
      sessionToken: randomUUID(),
      expires: new Date(Date.now() + 60_000),
    },
  });

describe("deleteUser", () => {
  it("removes all of the user's data, and nothing else", async () => {
    const alice = await newUser();
    const bob = await newUser();
    const folder = (await db.folder.findFirst({
      where: { userId: alice.id },
    }))!;
    const set = await createSet(alice.id, folder.id, {
      title: "Hers",
      pairs: [{ term: "one", definition: "uno" }],
    });
    await addSession(alice.id);
    await setVisibility(alice.id, set.id, true);
    const shared = await getViewableSet(alice.id, set.id);
    const copy = await copySet(bob.id, shared!.shareToken!);

    await deleteUser(alice.id);

    expect(await db.user.findUnique({ where: { id: alice.id } })).toBeNull();
    expect(await db.folder.count({ where: { userId: alice.id } })).toBe(0);
    expect(await db.set.count({ where: { id: set.id } })).toBe(0);
    expect(await db.pair.count({ where: { setId: set.id } })).toBe(0);
    expect(await db.session.count({ where: { userId: alice.id } })).toBe(0);
    expect(await getViewableSet(bob.id, copy.id)).not.toBeNull();
  });
});

describe("updatePassword", () => {
  it("ends the user's other sessions only", async () => {
    const user = await newUser();
    const other = await newUser();
    const keep = await addSession(user.id);
    await addSession(user.id);
    await addSession(other.id);

    await updatePassword(user.id, "new-hash", keep.sessionToken);

    const left = await db.session.findMany({ where: { userId: user.id } });
    expect(left.map((s) => s.sessionToken)).toEqual([keep.sessionToken]);
    expect(await db.session.count({ where: { userId: other.id } })).toBe(1);
  });
});
