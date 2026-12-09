// Direct database access for setting up browser tests. Uses plain SQL via
// `pg`: Playwright loads test files as CommonJS, and the generated Prisma
// client is an ES module it can't import. Only touch @e2e.test accounts
// here; e2e/cleanup.ts deletes them after the run.
import { randomUUID } from "node:crypto";
import "dotenv/config";
import pg from "pg";

export type LibrarySpec = {
  name: string;
  sets: {
    title: string;
    pairs: number;
    /** Text for each pair; the default is "Term N" / "Definition N". */
    pairText?: (n: number) => { term: string; definition: string };
  }[];
}[];

async function withClient<T>(run: (client: pg.Client) => Promise<T>) {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

/**
 * Gives an existing user these folders and sets (each set gets `pairs`
 * placeholder pairs, unless it says what to put in them). Returns the folder IDs by name.
 */
export function addLibrary(email: string, folders: LibrarySpec) {
  return withClient(async (client) => {
    const { rows } = await client.query<{ id: string }>(
      "SELECT id FROM users WHERE email = $1",
      [email],
    );
    if (!rows[0]) throw new Error(`No user with email ${email}`);
    const userId = rows[0].id;

    const ids: Record<string, string> = {};
    for (const folder of folders) {
      const folderId = randomUUID();
      ids[folder.name] = folderId;
      await client.query(
        `INSERT INTO folders (id, name, "userId", "updatedAt") VALUES ($1, $2, $3, now())`,
        [folderId, folder.name, userId],
      );
      for (const set of folder.sets) {
        const setId = randomUUID();
        await client.query(
          `INSERT INTO sets (id, title, "folderId", "updatedAt") VALUES ($1, $2, $3, now())`,
          [setId, set.title, folderId],
        );
        for (let position = 0; position < set.pairs; position++) {
          const n = position + 1;
          const { term, definition } = set.pairText?.(n) ?? {
            term: `Term ${n}`,
            definition: `Definition ${n}`,
          };
          await client.query(
            `INSERT INTO pairs (id, term, definition, position, "setId", "updatedAt")
             VALUES ($1, $2, $3, $4, $5, now())`,
            [randomUUID(), term, definition, position, setId],
          );
        }
      }
    }
    return ids;
  });
}

/**
 * Removes a user's folders, including the default one, leaving the account as
 * ones made before default folders existed.
 */
export function removeFolders(email: string) {
  return withClient(async (client) => {
    await client.query(
      `DELETE FROM folders USING users u
        WHERE folders."userId" = u.id AND u.email = $1`,
      [email],
    );
  });
}

/** Creates a user directly (no sign-in), for "someone else's data" tests. */
export function createUserDirectly(email: string) {
  return withClient(async (client) => {
    await client.query(
      `INSERT INTO users (id, email, name, "passwordHash", "updatedAt")
       VALUES ($1, $2, 'Someone else', 'not-a-real-hash', now())`,
      [randomUUID(), email],
    );
    return { email };
  });
}

/** A set's folder name and pairs in order, read straight from the database. */
export function getSetByTitle(email: string, title: string) {
  return withClient(async (client) => {
    const { rows: sets } = await client.query<{ id: string; folder: string }>(
      `SELECT s.id, f.name AS folder
         FROM sets s JOIN folders f ON f.id = s."folderId"
         JOIN users u ON u.id = f."userId"
        WHERE u.email = $1 AND s.title = $2`,
      [email, title],
    );
    if (sets.length !== 1) return null;
    const { rows: pairs } = await client.query<{
      term: string;
      definition: string;
    }>(
      `SELECT term, definition FROM pairs WHERE "setId" = $1 ORDER BY position`,
      [sets[0].id],
    );
    return { folder: sets[0].folder, pairs };
  });
}

/** A set's pair IDs, keyed by term. */
export function getPairIds(setId: string) {
  return withClient(async (client) => {
    const { rows } = await client.query<{ id: string; term: string }>(
      `SELECT id, term FROM pairs WHERE "setId" = $1`,
      [setId],
    );
    return Object.fromEntries(rows.map((row) => [row.term, row.id]));
  });
}

/** The ID of the user's set with this title (throws if there isn't one). */
export function getSetId(email: string, title: string) {
  return withClient(async (client) => {
    const { rows } = await client.query<{ id: string }>(
      `SELECT s.id FROM sets s
         JOIN folders f ON f.id = s."folderId"
         JOIN users u ON u.id = f."userId"
        WHERE u.email = $1 AND s.title = $2`,
      [email, title],
    );
    if (rows.length !== 1) throw new Error(`Expected one set "${title}"`);
    return rows[0].id;
  });
}

/** How many rows a set has in the database: the set itself and its pairs. */
export function countSetRows(setId: string) {
  return withClient(async (client) => {
    const sets = await client.query<{ count: string }>(
      `SELECT count(*) FROM sets WHERE id = $1`,
      [setId],
    );
    const pairs = await client.query<{ count: string }>(
      `SELECT count(*) FROM pairs WHERE "setId" = $1`,
      [setId],
    );
    return {
      sets: Number(sets.rows[0].count),
      pairs: Number(pairs.rows[0].count),
    };
  });
}
