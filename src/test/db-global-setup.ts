// Runs once before the database tests: makes sure the test database exists,
// applies migrations to it, and empties it.
import { execSync } from "node:child_process";
import pg from "pg";

export default async function setup() {
  const testUrl = process.env.TEST_DATABASE_URL;
  if (!testUrl) {
    throw new Error("DATABASE_URL must be set (copy .env.example to .env).");
  }

  // Connect to the server's built-in "postgres" database to create ours.
  const testDbName = new URL(testUrl).pathname.slice(1);
  const adminUrlObject = new URL(testUrl);
  adminUrlObject.pathname = "/postgres";
  const adminUrl = adminUrlObject.toString();
  const admin = new pg.Client({ connectionString: adminUrl });
  try {
    await admin.connect();
  } catch (error) {
    throw new Error(
      `Can't reach Postgres at ${new URL(adminUrl).host}. Is it running? ` +
        "Start it with `docker compose up -d`.",
      { cause: error },
    );
  }
  try {
    const { rowCount } = await admin.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [testDbName],
    );
    if (!rowCount) {
      await admin.query(`CREATE DATABASE "${testDbName.replace(/"/g, '""')}"`);
    }
  } finally {
    await admin.end();
  }

  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: "ignore",
  });

  const test = new pg.Client({ connectionString: testUrl });
  await test.connect();
  try {
    await test.query("TRUNCATE users, folders, sets, pairs CASCADE");
  } finally {
    await test.end();
  }
}
