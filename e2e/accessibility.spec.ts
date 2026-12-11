import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { addLibrary, getSetId } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, openSidebar, signUp, type User } from "./helpers";

/**
 * Runs axe (WCAG 2.0/2.1 A and AA rules) on the page as it is now and
 * fails on any serious or critical problem, listing what and where. Next's
 * own dev overlay isn't ours, so it's left out.
 */
async function expectAccessible(page: Page, where: string) {
  // Let fades and colour changes finish: axe reads the colours as they are
  // at that instant, and halfway through a fade they're neither state's.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .map((animation) => animation.finished.catch(() => {})),
    ),
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude("nextjs-portal")
    .analyze();
  if (process.env.AXE_VERBOSE) {
    for (const v of violations) {
      console.log(
        `[${where}] ${v.impact} ${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(" ")}`,
      );
    }
  }
  const serious = violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  const report = serious.map(
    (v) =>
      `${v.impact} ${v.id}: ${v.help}\n` +
      v.nodes
        .slice(0, 3)
        .map((n) => `    ${n.target.join(" ")}\n      ${n.failureSummary}`)
        .join("\n"),
  );
  expect(report, `accessibility problems on ${where}`).toEqual([]);
}

async function setUp(page: Page, user: User) {
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  const folders = await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "French", pairs: 6 }] },
    { name: "Science", sets: [{ title: "Elements", pairs: 4 }] },
  ]);
  return { folders, setId: await getSetId(user.email, "French") };
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });

    test("sign-up, login and not-found pages", async ({
      page,
      newUser,
      allowConsoleErrors,
    }) => {
      allowConsoleErrors(/status of 404/); // the not-found page is a real 404
      await page.goto("/login");
      await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
      await expectAccessible(page, "login");

      await page.goto("/signup");
      await expect(
        page.getByRole("heading", { name: "Sign up" }),
      ).toBeVisible();
      await expectAccessible(page, "sign-up");

      // With errors showing.
      await page.getByRole("button", { name: "Create account" }).click();
      await expect(page.getByText("Enter your email.")).toBeVisible();
      await expectAccessible(page, "sign-up with errors");

      const user = newUser();
      await signUp(page, user);
      await expectSignedInAs(page, user.name);
      await expectAccessible(page, "empty library");
      await page.goto("/missing/page");
      await expect(
        page.getByRole("heading", { name: "Page not found" }),
      ).toBeVisible();
      await expectAccessible(page, "not found");
    });

    test("library, folder, set, create and edit pages", async ({
      page,
      newUser,
    }) => {
      test.setTimeout(60_000);
      const { folders, setId } = await setUp(page, newUser());

      await page.goto("/library");
      await expect(page.getByRole("link", { name: "French" })).toBeVisible();
      await expectAccessible(page, "library");

      await openSidebar(page);
      await expectAccessible(page, "library with the sidebar open");

      await page.goto(`/library/folders/${folders.Languages}`);
      await expect(
        page.getByRole("heading", { name: "Languages" }),
      ).toBeVisible();
      await expectAccessible(page, "folder");

      await page.goto(`/sets/${setId}`);
      await expect(page.getByRole("heading", { name: "French" })).toBeVisible();
      await expectAccessible(page, "set overview");

      await page.goto(`/sets/${setId}/edit`);
      await expect(
        page.getByRole("button", { name: "Save changes" }),
      ).toBeVisible();
      await expectAccessible(page, "edit set");

      await page.goto("/sets/new");
      await expect(
        page.getByRole("button", { name: "Create set" }),
      ).toBeVisible();
      await expectAccessible(page, "create set");
      // With every kind of error showing.
      await page.getByRole("button", { name: "Create set" }).click();
      await expect(page.getByRole("alert").first()).toBeVisible();
      // The button dims while saving; wait for it to come back before looking.
      await expect(
        page.getByRole("button", { name: "Create set" }),
      ).toBeEnabled();
      await expectAccessible(page, "create set with errors");
    });

    test("every study mode, before and after answering", async ({
      page,
      newUser,
    }) => {
      test.setTimeout(90_000);
      const { setId } = await setUp(page, newUser());
      const mode = (slug: string) => page.goto(`/sets/${setId}/study/${slug}`);

      await page.goto(`/sets/${setId}`);
      await expect(
        page.getByRole("button", { name: "Flip", exact: true }),
      ).toBeVisible();
      await expectAccessible(page, "flashcards");
      await page.getByRole("button", { name: "Flip", exact: true }).click();
      await expectAccessible(page, "flashcards, flipped");

      await mode("learn");
      const answer = page.getByLabel(/^Type the/);
      await expect(answer).toBeVisible();
      await expectAccessible(page, "learn");
      await answer.fill("wrong answer");
      await page.getByRole("button", { name: "Check" }).click();
      await expect(page.getByRole("status").first()).toBeVisible();
      await expectAccessible(page, "learn, after a wrong answer");

      await mode("written");
      await expect(page.getByLabel(/^Type the/)).toBeVisible();
      await expectAccessible(page, "written");

      await mode("copy-area");
      await expect(page.getByRole("button", { name: /Show/ })).toBeVisible();
      await expectAccessible(page, "copy area");

      await mode("matching");
      await expect(page.getByRole("group", { name: "Terms" })).toBeVisible();
      await expectAccessible(page, "matching");
      // A wrong pair flashing red, and a pair fading green.
      const terms = page
        .getByRole("group", { name: "Terms" })
        .getByRole("button");
      const definitions = page
        .getByRole("group", { name: "Definitions" })
        .getByRole("button");
      await terms.first().click();
      await definitions.first().click();
      await expectAccessible(page, "matching, after a pick");

      await mode("test");
      await expect(
        page.getByRole("button", { name: "Start test" }),
      ).toBeVisible();
      await expectAccessible(page, "test settings");
      await page.getByRole("button", { name: "Start test" }).click();
      await expect(page.getByText(/^Question 1 of/).first()).toBeVisible();
      await expectAccessible(page, "test question");
    });

    test("answer feedback colours, dialogs and menus", async ({
      page,
      newUser,
    }) => {
      test.setTimeout(90_000);
      const { folders, setId } = await setUp(page, newUser());
      const mode = (slug: string) => page.goto(`/sets/${setId}/study/${slug}`);

      // Learn: the green "correct" and red "not quite" boxes.
      await mode("learn");
      const definitionText = await page
        .locator("section p")
        .first()
        .textContent();
      const term = `Term ${definitionText!.replace("Definition ", "")}`;
      await page.getByLabel(/^Type the/).fill(term);
      await page.getByRole("button", { name: "Check" }).click();
      await expect(page.getByRole("status").first()).toBeVisible();
      await expectAccessible(page, "learn, correct");

      // Written: a wrong answer shows the answer to copy.
      await mode("written");
      await page.getByLabel(/^Type the/).fill("nope");
      await page.getByRole("button", { name: "Check" }).click();
      await expect(page.getByRole("status").first()).toBeVisible();
      await expectAccessible(page, "written, wrong");

      // Copy Area: the box going green when it matches.
      await mode("copy-area");
      const shownDefinition = await page
        .locator("section p")
        .nth(1)
        .textContent();
      await page.getByRole("textbox").fill(shownDefinition!.trim());
      await expectAccessible(page, "copy area, matching text");

      // Matching: a wrong pair flashing red, then a matched pair.
      await mode("matching");
      const terms = page
        .getByRole("group", { name: "Terms" })
        .getByRole("button");
      const definitions = page
        .getByRole("group", { name: "Definitions" })
        .getByRole("button");
      await expect(terms).toHaveCount(6);
      const [first, second] = (await terms.allTextContents()).map((t) =>
        t.replace("Term ", ""),
      );
      await terms
        .filter({ hasText: `Term ${first}` })
        .first()
        .click();
      await definitions
        .filter({ hasText: new RegExp(`^Definition ${second}$`) })
        .click();
      await expect(page.getByRole("status").first()).not.toBeEmpty();
      await expectAccessible(page, "matching, wrong pair");
      await terms.filter({ hasText: new RegExp(`^Term ${second}$`) }).click();
      await expectAccessible(page, "matching, a pair made");

      // Test results: green correct and red incorrect cards.
      await mode("test");
      await page
        .getByRole("spinbutton", { name: /^Multiple choice/ })
        .fill("2");
      for (const name of [/^True/, /^Matching/, /^Written/]) {
        await page.getByRole("spinbutton", { name }).fill("0");
      }
      await page.getByRole("button", { name: "Start test" }).click();
      for (let n = 0; n < 2; n++) {
        await page.locator("label:has(input[type=radio])").nth(n).click();
        await page
          .getByRole("button", { name: /^(Next|Finish test)$/ })
          .click();
      }
      await expect(
        page.getByRole("heading", { name: "Test finished" }),
      ).toBeVisible();
      await expectAccessible(page, "test results");

      // Dialogs and menus over the library.
      await page.goto(`/library/folders/${folders.Languages}`);
      await page
        .getByRole("button", { name: "Actions for folder Languages" })
        .click();
      await expect(
        page.getByRole("menuitem", { name: "Rename" }),
      ).toBeVisible();
      await expectAccessible(page, "folder menu");
      await page.getByRole("menuitem", { name: "Delete" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectAccessible(page, "delete folder dialog");
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Actions for French" }).click();
      await page.getByRole("menuitem", { name: /Move/ }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectAccessible(page, "move set dialog");
    });
  });
}
