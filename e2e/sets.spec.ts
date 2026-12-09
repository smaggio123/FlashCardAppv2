import type { Page } from "@playwright/test";
import { addLibrary, removeFolders } from "./db";
import { expect, test } from "./fixtures";
import {
  expectFolders,
  expectSignedInAs,
  field,
  openSidebar,
  signUp,
  text,
} from "./helpers";

const setRows = (page: Page) =>
  page.getByRole("list", { name: "Sets" }).getByRole("listitem");
const row = (page: Page, title: string) =>
  setRows(page).filter({ hasText: title });

async function openSetMenuItem(page: Page, title: string, item: string) {
  await page.getByRole("button", { name: `Actions for ${title}` }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

/**
 * Marks the current document so a test can tell later that the page was
 * updated in place rather than reloaded.
 */
async function markDocument(page: Page) {
  await page.evaluate(() => {
    (window as unknown as { testMarker: boolean }).testMarker = true;
  });
}
async function expectSameDocument(page: Page) {
  expect(
    await page.evaluate(
      () => (window as unknown as { testMarker?: boolean }).testMarker,
    ),
  ).toBe(true);
}

test.beforeEach(async ({ page, newUser }) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  // These tests are about the folders below and no others.
  await removeFolders(user.email);
  await addLibrary(user.email, [
    {
      name: "Languages",
      sets: [
        { title: "French basics", pairs: 3 },
        { title: "Spanish numbers", pairs: 1 },
      ],
    },
    { name: "Science", sets: [{ title: "Chemical elements", pairs: 4 }] },
  ]);
  await page.reload();
  await expect(setRows(page)).toHaveCount(3);
});

test("moving a set updates the list without a page reload", async ({
  page,
}) => {
  await markDocument(page);

  await openSetMenuItem(page, "French basics", "Move to folder");
  const dialog = page.getByRole("dialog", { name: "Move “French basics”" });
  await expect(dialog).toContainText("Currently in Languages.");
  // Only the other folders are offered.
  await expect(dialog.getByRole("radio")).toHaveCount(1);
  await dialog.getByRole("radio", { name: "Science" }).check();
  await dialog.getByRole("button", { name: "Move" }).click();

  await expect(dialog).toBeHidden();
  await expect(row(page, "French basics")).toContainText("3 terms · Science");
  await expectFolders(page, ["All3", "Languages1", "Science2"]);
  await expectSameDocument(page);

  // In the folder views, the set is now listed under Science only.
  await openSidebar(page);
  await page.getByRole("link", { name: /^Languages/ }).click();
  await expect(setRows(page)).toHaveText([/Spanish numbers/]);
  await openSidebar(page);
  await page.getByRole("link", { name: /^Science/ }).click();
  await expect(setRows(page)).toHaveCount(2);
  await expect(row(page, "French basics")).toBeVisible();
});

test("moving a set out of the open folder removes it from the list", async ({
  page,
}) => {
  await openSidebar(page);
  await page.getByRole("link", { name: /^Languages/ }).click();
  await expect(setRows(page)).toHaveCount(2);
  await markDocument(page);

  await openSetMenuItem(page, "Spanish numbers", "Move to folder");
  await page.getByRole("button", { name: "Move" }).click();

  await expect(setRows(page)).toHaveText([/French basics/]);
  await expectSameDocument(page);
});

test("rename a set", async ({ page }) => {
  await openSetMenuItem(page, "Spanish numbers", "Rename");
  const dialog = page.getByRole("dialog", { name: "Rename set" });
  await expect(field(page, "Title")).toHaveValue("Spanish numbers");

  await field(page, "Title").fill("   ");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("Enter a title.")).toBeVisible();

  await field(page, "Title").fill("Spanish numbers 1-10");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await expect(row(page, "Spanish numbers 1-10")).toContainText(
    "1 term · Languages",
  );
});

test("delete a set after confirming", async ({ page }) => {
  await openSetMenuItem(page, "French basics", "Delete");
  const dialog = page.getByRole("dialog", { name: "Delete “French basics”?" });
  await expect(dialog).toContainText("This also deletes its 3 terms.");

  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(setRows(page)).toHaveCount(3);

  await openSetMenuItem(page, "French basics", "Delete");
  await dialog.getByRole("button", { name: "Delete set" }).click();
  await expect(dialog).toBeHidden();
  await expect(setRows(page)).toHaveCount(2);
  await expect(row(page, "French basics")).toHaveCount(0);
  await expectFolders(page, ["All2", "Languages1", "Science1"]);
});

test("moving needs another folder", async ({ page }) => {
  // Delete Science so Languages is the only folder left.
  await openSidebar(page);
  await page.getByRole("link", { name: /^Science/ }).click();
  await page
    .getByRole("button", { name: "Actions for folder Science" })
    .click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete folder" }).click();
  await expect(page).toHaveURL("/library");

  await openSetMenuItem(page, "French basics", "Move to folder");
  const dialog = page.getByRole("dialog", { name: "Move “French basics”" });
  await expect(
    text(
      page,
      "There are no other folders yet. Create one with New folder in the sidebar.",
    ),
  ).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Move" })).toBeDisabled();
});
