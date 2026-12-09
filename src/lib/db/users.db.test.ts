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
