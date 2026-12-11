import type { Page } from "@playwright/test";
import { addLibrary } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, openSidebar, signUp, text } from "./helpers";

const setRows = (page: Page) =>
  page.getByRole("list", { name: "Sets" }).getByRole("listitem");
const search = (page: Page) =>
  page.getByRole("searchbox", { name: "Search sets" });

test.beforeEach(async ({ page, newUser }) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    {
      name: "Languages",
      sets: [
        { title: "French basics", pairs: 2 },
        { title: "French verbs", pairs: 2 },
        { title: "Spanish numbers", pairs: 2 },
      ],
    },
    { name: "Science", sets: [{ title: "Chemical elements", pairs: 2 }] },
  ]);
  await page.reload();
  await expect(setRows(page)).toHaveCount(4);
});

test("the set list filters by title as you type", async ({ page }) => {
  // Typed key by key, so every keystroke updates the list.
  await search(page).pressSequentially("fre");
  await expect(setRows(page)).toHaveCount(2);
  // All sets is newest first, so check each match rather than the order.
  await expect(setRows(page).filter({ hasText: "French basics" })).toHaveCount(
    1,
  );
  await expect(setRows(page).filter({ hasText: "French verbs" })).toHaveCount(
    1,
  );
  await expect(page.getByRole("main").getByRole("status")).toHaveText(
    "2 sets match",
  );

  await search(page).pressSequentially("nch ver");
  await expect(setRows(page)).toHaveText([/French verbs/]);

  await search(page).fill("biology");
  await expect(setRows(page)).toHaveCount(0);
  await expect(text(page, "No sets match “biology”.")).toBeVisible();

  // Escape clears the search and brings every set back.
  await search(page).press("Escape");
  await expect(search(page)).toHaveValue("");
  await expect(setRows(page)).toHaveCount(4);
});

test("search applies within the open folder", async ({ page }) => {
  await search(page).fill("e");
  await expect(setRows(page)).toHaveCount(4);

  // Another folder starts with an empty search.
  await openSidebar(page);
  await page.getByRole("link", { name: /^Science/ }).click();
  await expect(page.getByRole("heading", { name: "Science" })).toBeVisible();
  await expect(search(page)).toHaveValue("");
  await expect(page).not.toHaveURL(/q=/);
  await expect(setRows(page)).toHaveText([/Chemical elements/]);

  await search(page).fill("french");
  await expect(text(page, "No sets match “french”.")).toBeVisible();
});

test("the search stays through a refresh and Back", async ({ page }) => {
  await search(page).pressSequentially("french v");
  await expect(page).toHaveURL(/\/library\?q=french\+v$/);

  await page.reload();
  await expect(search(page)).toHaveValue("french v");
  await expect(setRows(page)).toHaveText([/French verbs/]);

  await page.getByRole("link", { name: "French verbs" }).click();
  await expect(
    page.getByRole("heading", { name: "French verbs" }),
  ).toBeVisible();
  await page.goBack();
  await expect(search(page)).toHaveValue("french v");
  await expect(setRows(page)).toHaveText([/French verbs/]);

  await search(page).press("Escape");
  await expect(page).toHaveURL(/\/library$/);
  await expect(setRows(page)).toHaveCount(4);
});
