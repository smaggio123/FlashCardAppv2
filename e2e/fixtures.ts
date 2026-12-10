import { randomUUID } from "node:crypto";
import { test as base, expect } from "@playwright/test";
import { E2E_EMAIL_DOMAIN } from "./cleanup";

/**
 * Playwright's `test`, plus:
 * - every test fails if the page logs a console error or throws. In dev,
 *   Next reports render problems (such as prerender errors) this way, so
 *   they can't slip past a passing test.
 * - `newUser()` makes unique sign-up details that the cleanup step removes.
 * - Next's dev tools badge is hidden. It isn't part of the app, can be dragged
 *   to any corner (the running dev server remembers which), and on a phone
 *   screen can then cover a button the test needs.
 */
/**
 * Console errors that aren't the app's fault. Keep this list short and
 * specific: every entry hides a class of errors from the tests.
 */
const IGNORED_ERRORS = [
  // React's development-only profiling (the Server Components tracks in
  // Chrome DevTools) calls performance.measure() with entry names starting
  // with a zero-width space. For a prefetch render that a redirect cuts
  // short, the end time can come out negative and Chrome rejects it. Not
  // present in production builds.
  /^Failed to execute 'measure' on 'Performance': '​.*' cannot have a negative time stamp\.$/,
];

/** Patterns the running test has allowed (one test runs per worker at a time). */
const allowed: RegExp[] = [];

export const test = base.extend<{
  consoleErrors: string[];
  /**
   * For a test that causes errors on purpose (a missing page, a failing
   * server): console errors matching these are expected in that test only.
   */
  allowConsoleErrors: (...patterns: RegExp[]) => void;
  newUser: () => { name: string; email: string; password: string };
}>({
  allowConsoleErrors: async ({}, provide) => {
    // Filled in by the test; read by consoleErrors below.
    await provide((...patterns) => allowed.push(...patterns));
    allowed.length = 0;
  },
  consoleErrors: [
    // Playwright calls this argument `use` in its docs; it's renamed here
    // because React's hooks lint rule mistakes `use(...)` for React's hook.
    async ({ page, allowConsoleErrors }, provide) => {
      void allowConsoleErrors;
      const errors: string[] = [];
      const record = (text: string) => {
        if (!IGNORED_ERRORS.some((pattern) => pattern.test(text))) {
          errors.push(text);
        }
      };
      page.on("console", (message) => {
        if (message.type() === "error") record(message.text());
      });
      page.on("pageerror", (error) => record(error.message));
      await page.addInitScript(() => {
        document.addEventListener("DOMContentLoaded", () => {
          const style = document.createElement("style");
          style.textContent = "nextjs-portal { display: none !important }";
          document.head.append(style);
        });
      });
      await provide(errors);
      const unexpected = errors.filter(
        (text) => !allowed.some((pattern) => pattern.test(text)),
      );
      expect(unexpected, "console errors during the test").toEqual([]);
    },
    { auto: true },
  ],
  newUser: async ({}, provide) => {
    await provide(() => {
      const id = randomUUID().slice(0, 8);
      return {
        name: `E2E ${id}`,
        email: `user-${id}@${E2E_EMAIL_DOMAIN}`,
        password: `pw-${randomUUID()}`,
      };
    });
  },
});

export { expect };
