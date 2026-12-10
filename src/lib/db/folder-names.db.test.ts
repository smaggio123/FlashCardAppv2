import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { db } from "./client";
import {
  DefaultFolderError,
  DuplicateNameError,
  NotFoundError,
} from "./errors";
import {
  createFolder,
  deleteFolder,
  listFolders,
  renameFolder,
} from "./folders";

async function createUser() {
  const user = await db.user.create({
    data: {
      email: `${randomUUID()}@test.local`,
      passwordHash: "not-a-real-hash",
    },
  });
  return user.id;
}

describe("the default folder", () => {
  it("can be renamed but not deleted", async () => {
    const user = await createUser();
    const { id } = await db.folder.create({
      data: { name: "My sets", userId: user, isDefault: true },
    });

    await renameFolder(user, id, "Inbox");
    await expect(deleteFolder(user, id, {})).rejects.toThrow(
      DefaultFolderError,
    );
    expect(await listFolders(user)).toMatchObject([
      { name: "Inbox", isDefault: true },
    ]);
    // To anyone else it simply doesn't exist.
    await expect(deleteFolder(await createUser(), id, {})).rejects.toThrow(
      NotFoundError,
    );
  });
});

describe("folder names", () => {
  it("are unique per user, ignoring case", async () => {
    const user = await createUser();
    await createFolder(user, { name: "Spanish" });
    const other = await createFolder(user, { name: "French" });

    await expect(createFolder(user, { name: "spanish" })).rejects.toThrow(
      DuplicateNameError,
    );
    await expect(renameFolder(user, other.id, "SPANISH")).rejects.toThrow(
      DuplicateNameError,
    );
  });

  it("can be re-cased, and reused by another user", async () => {
    const user = await createUser();
    const folder = await createFolder(user, { name: "spanish" });
    await renameFolder(user, folder.id, "Spanish");
    await expect(
      createFolder(await createUser(), { name: "Spanish" }),
    ).resolves.toMatchObject({ name: "Spanish" });
  });

  it("the migration renames duplicates that already exist", async () => {
    const user = await createUser();
    const long = "x".repeat(50);
    const names = ["Verbs", "verbs", "Verbs (2)", long, long];
    const sql = readFileSync(
      "prisma/migrations/20261209000000_unique_folder_names/migration.sql",
      "utf8",
    );

    const client = new pg.Client({
      connectionString: process.env.DATABASE_URL,
    });
    await client.connect();
    try {
      // As the database was before the migration, then migrate again. In a
      // transaction, so a failure leaves the index in place.
      await client.query("BEGIN");
      await client.query('DROP INDEX "folders_userId_lower_name_key"');
      for (const [i, name] of names.entries()) {
        await client.query(
          `INSERT INTO folders (id, name, "userId", "createdAt", "updatedAt")
           VALUES ($1, $2, $3, now() + $4 * interval '1 second', now())`,
          [randomUUID(), name, user, i],
        );
      }
      await client.query(sql);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      await client.end();
    }

    const after = (await listFolders(user)).map((folder) => folder.name);
    expect(after.sort()).toEqual(
      ["Verbs", "verbs (3)", "Verbs (2)", long, `${"x".repeat(46)} (2)`].sort(),
    );
  });
});
