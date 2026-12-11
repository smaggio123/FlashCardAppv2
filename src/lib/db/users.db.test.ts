import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { db } from "./client";
import { createUser, EmailTakenError, findUserForSignIn } from "./users";

afterAll(async () => {
  await db.$disconnect();
});

function uniqueEmail() {
  return `user-${randomUUID()}@test.local`;
}

describe("createUser", () => {
  it("stores the email normalized and never returns the hash", async () => {
    const email = uniqueEmail();
    const user = await createUser({
      email: `  ${email.toUpperCase()} `,
      name: "Ada",
      passwordHash: "hash",
    });

    expect(user).toEqual({ id: user.id, email, name: "Ada" });
    expect((await findUserForSignIn(email))?.passwordHash).toBe("hash");
  });

  it("gives the new account a default folder", async () => {
    const user = await createUser({
      email: uniqueEmail(),
      name: null,
      passwordHash: "hash",
    });

    expect(
      await db.folder.findMany({
        where: { userId: user.id },
        select: { name: true, isDefault: true },
      }),
    ).toEqual([{ name: "My sets", isDefault: true }]);
  });

  it("rejects an email that's already registered, in any case", async () => {
    const email = uniqueEmail();
    await createUser({ email, name: null, passwordHash: "hash" });

    await expect(
      createUser({ email: email.toUpperCase(), name: null, passwordHash: "x" }),
    ).rejects.toThrow(EmailTakenError);
    expect(await db.user.count({ where: { email } })).toBe(1);
  });

  it("lets only one of two simultaneous sign-ups win", async () => {
    const email = uniqueEmail();
    const results = await Promise.allSettled([
      createUser({ email, name: null, passwordHash: "a" }),
      createUser({ email, name: null, passwordHash: "b" }),
    ]);

    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((r) => r.status === "rejected");
    expect((rejected as PromiseRejectedResult).reason).toBeInstanceOf(
      EmailTakenError,
    );
  });
});

describe("one account per mailbox", () => {
  const create = (email: string) =>
    createUser({ email, name: null, passwordHash: "not-a-real-hash" });

  it('refuses another "+" form of an address, either way round', async () => {
    const id = randomUUID();
    await create(`${id}+one@test.local`);
    for (const email of [
      `${id}@test.local`,
      `${id}+two@test.local`,
      `${id.toUpperCase()}+one@TEST.local`,
    ]) {
      await expect(create(email)).rejects.toThrow(EmailTakenError);
    }
  });

  it("allows other names and other domains", async () => {
    const id = randomUUID();
    await create(`${id}@test.local`);
    for (const email of [
      `${id}x@test.local`,
      `${id}y+tag@test.local`,
      `${id}@other.local`,
      `${id}+tag@sub.test.local`,
    ]) {
      await expect(create(email)).resolves.toBeTruthy();
    }
  });

  it("lets only one of two racing sign-ups through", async () => {
    const id = randomUUID();
    const results = await Promise.allSettled([
      create(`${id}+a@test.local`),
      create(`${id}+b@test.local`),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("leaves signing in to the exact address", async () => {
    const id = randomUUID();
    await create(`${id}+one@test.local`);
    expect(await findUserForSignIn(`${id}+one@test.local`)).not.toBeNull();
    expect(await findUserForSignIn(`${id}@test.local`)).toBeNull();
  });
});
