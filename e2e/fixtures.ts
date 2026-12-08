import { randomUUID } from "node:crypto";
import { test as base, expect } from "@playwright/test";
import { E2E_EMAIL_DOMAIN } from "./cleanup";

/**
 * Playwright's `test`, plus:
 * - every test fails if the page logs a console error or throws. In dev,
 *   Next reports render problems (such as prerender errors) this way, so
 *   they can't slip past a passing test.
 * - `newUser()` makes unique sign-up details that the cleanup step removes.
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

export const test = base.extend<{
  consoleErrors: string[];
  newUser: () => { name: string; email: string; password: string };
}>({
  consoleErrors: [
    // Playwright calls this argument `use` in its docs; it's renamed here
    // because React's hooks lint rule mistakes `use(...)` for React's hook.
    async ({ page }, provide) => {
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
      await provide(errors);
      expect(errors, "console errors during the test").toEqual([]);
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
