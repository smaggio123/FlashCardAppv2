import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { db } from "./client";
import { createFolder } from "./folders";
import { createSet, getSet, listSets, markSetOpened } from "./sets";

async function createUser() {
  const user = await db.user.create({
    data: {
      email: `${randomUUID()}@test.local`,
      passwordHash: "not-a-real-hash",
    },
  });
  return user.id;
}

describe("last opened", () => {
  it("orders the sets, without counting as an edit", async () => {
    const user = await createUser();
    const folder = (await createFolder(user, { name: "F" })).id;
    const first = await createSet(user, folder, { title: "First" });
    await createSet(user, folder, { title: "Second" });
    const titles = async () => (await listSets(user)).map((set) => set.title);
    expect(await titles()).toEqual(["Second", "First"]);
    const before = (await getSet(user, first.id))!.updatedAt;

    await markSetOpened(user, first.id);

    expect(await titles()).toEqual(["First", "Second"]);
    const [top] = await listSets(user);
    expect(top.updatedAt).toEqual(before);
  });

  it("another user can't touch it", async () => {
    const user = await createUser();
    const folder = (await createFolder(user, { name: "F" })).id;
    const set = await createSet(user, folder, { title: "Mine" });
    const opened = async () =>
      (await db.set.findUniqueOrThrow({ where: { id: set.id } })).lastOpenedAt;
    const before = await opened();

    await markSetOpened(await createUser(), set.id);

    expect(await opened()).toEqual(before);
  });
});
