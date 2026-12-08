import "dotenv/config";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Database tests run against a separate database (by default the dev
// database name with "_test" appended) so they never touch dev data.
if (!process.env.TEST_DATABASE_URL && process.env.DATABASE_URL) {
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = `${url.pathname}_test`;
  process.env.TEST_DATABASE_URL = url.toString();
}

// Tests that need Postgres are named *.db.test.ts.
const dbTests = "src/**/*.db.test.ts";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(
        new URL("./src/test/server-only-stub.ts", import.meta.url),
      ),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          // Pure logic tests run in Node. Component tests can opt in to the
          // DOM with a `// @vitest-environment jsdom` comment at the top of
          // the file.
          environment: "node",
          include: ["src/**/*.test.{ts,tsx}"],
          exclude: [dbTests],
        },
      },
      {
        extends: true,
        test: {
          name: "db",
          environment: "node",
          include: [dbTests],
          globalSetup: ["src/test/db-global-setup.ts"],
          env: {
            DATABASE_URL: process.env.TEST_DATABASE_URL ?? "",
            AUTH_SECRET: "test-secret-not-used-outside-tests",
            AUTH_URL: "http://localhost:3000",
          },
          // Files share one database, so run them one at a time.
          fileParallelism: false,
          // next-auth imports "next/server" without an extension, which
          // Node's ESM loader can't resolve; let Vite process it instead.
          server: { deps: { inline: ["next-auth"] } },
        },
      },
    ],
  },
});
