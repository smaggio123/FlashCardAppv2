// Runs before and after the Playwright suite (globalSetup / globalTeardown).
// The browser tests use the dev server, and so the dev database. Every
// account they create has an @e2e.test email, and this deletes those
// accounts (their sessions and data go with them by cascade). Nothing else
// in the database is touched.
import "dotenv/config";
import pg from "pg";

export const E2E_EMAIL_DOMAIN = "e2e.test";

export default async function cleanup() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL must be set (copy .env.example to .env).");
  }
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    await client.query("DELETE FROM users WHERE email LIKE $1", [
      `%@${E2E_EMAIL_DOMAIN}`,
    ]);
  } finally {
    await client.end();
  }
}
