import type { Page } from "@playwright/test";
import { addLibrary, getPairIds, getSetByTitle, getSetId } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, field, signUp, type User } from "./helpers";

const setRows = (page: Page) =>
  page.getByRole("list", { name: "Sets" }).getByRole("listitem");
const termRows = (page: Page) =>
  page.getByRole("list", { name: "Terms" }).getByRole("listitem");
const termValues = (page: Page) =>
  page
    .locator('input[name="term"]')
    .filter({ visible: true })
    .evaluateAll((inputs) => inputs.map((i) => (i as HTMLInputElement).value));

async function openSetMenuItem(page: Page, title: string, item: string) {
  await page.getByRole("button", { name: `Actions for ${title}` }).click();
  await page.getByRole("menuitem", { name: item }).click();
}

async function setUp(page: Page, user: User) {
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  // addLibrary gives pairs "Term n" / "Definition n".
  const ids = await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "Numbers", pairs: 3 }] },
    { name: "Science", sets: [] },
  ]);
  await page.reload();
  return ids;
}

test("edits to a set persist after reload", async ({ page, newUser }) => {
  const user = newUser();
  const folderIds = await setUp(page, user);

  await openSetMenuItem(page, "Numbers", "Edit");
  await expect(page).toHaveURL(/\/sets\/[^/]+\/edit$/);
  const editUrl = page.url();
  await expect(page.getByRole("heading", { name: "Edit set" })).toBeVisible();
  await expect(field(page, "Title")).toHaveValue("Numbers");
  expect(await termValues(page)).toEqual(["Term 1", "Term 2", "Term 3"]);
  const setId = await getSetId(user.email, "Numbers");
  const idsBefore = await getPairIds(setId);

  // Change the title, folder and a definition; move row 3 to the top,
  // remove the old first row, and add a new row at the end.
  await field(page, "Title").fill("Numbers, edited");
  await field(page, "Folder").selectOption({ label: "Science" });
  await field(page, "Definition 2").fill("Changed definition");
  await page.getByRole("button", { name: "Move row 3 up" }).click();
  await expect(
    page.getByRole("button", { name: "Move row 2 up" }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Move row 2 up" }).click();
  expect(await termValues(page)).toEqual(["Term 3", "Term 1", "Term 2"]);
  await page.getByRole("button", { name: "Remove row 2" }).click();
  await page.getByRole("button", { name: "Add term" }).click();
  await field(page, "Term 3").fill("New term");
  await field(page, "Definition 3").fill("New definition");
  await page.getByRole("button", { name: "Save changes" }).click();

  // Saving opens the set's overview, which links to its (new) folder.
  await expect(page).toHaveURL(/\/sets\/(?!new$)[^/]+$/);
  await expect(
    page.getByRole("heading", { name: "Numbers, edited" }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Science" })
    .filter({ visible: true })
    .click();
  await expect(page).toHaveURL(`/library/folders/${folderIds.Science}`);
  await expect(setRows(page)).toHaveText([/Numbers, edited\s*3 terms/]);

  const expected = {
    folder: "Science",
    pairs: [
      { term: "Term 3", definition: "Definition 3" },
      { term: "Term 2", definition: "Changed definition" },
      { term: "New term", definition: "New definition" },
    ],
  };
  expect(await getSetByTitle(user.email, "Numbers, edited")).toEqual(expected);
  // Pairs that stayed keep their IDs through the editor.
  const idsAfter = await getPairIds(setId);
  expect(idsAfter["Term 2"]).toBe(idsBefore["Term 2"]);
  expect(idsAfter["Term 3"]).toBe(idsBefore["Term 3"]);
  expect(Object.values(idsBefore)).not.toContain(idsAfter["New term"]);

  // Reloading the editor shows exactly what was saved.
  await page.goto(editUrl);
  await page.reload();
  await expect(field(page, "Title")).toHaveValue("Numbers, edited");
  await expect(field(page, "Folder")).toHaveValue(folderIds.Science);
  expect(await termValues(page)).toEqual(["Term 3", "Term 2", "New term"]);
  await expect(field(page, "Definition 2")).toHaveValue("Changed definition");
});

test("the first row can't move up and the last can't move down", async ({
  page,
  newUser,
}) => {
  await setUp(page, newUser());
  await openSetMenuItem(page, "Numbers", "Edit");
  await expect(termRows(page)).toHaveCount(3);
  await expect(
    page.getByRole("button", { name: "Move row 1 up" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Move row 3 down" }),
  ).toBeDisabled();

  // Moving the last row up from the keyboard keeps focus on it.
  await page.getByRole("button", { name: "Move row 3 up" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  expect(await termValues(page)).toEqual(["Term 3", "Term 1", "Term 2"]);
  // Now at the top, so focus moves to its (enabled) down arrow.
  await expect(
    page.getByRole("button", { name: "Move row 1 down" }),
  ).toBeFocused();
});

test("editor forms start fresh after saving", async ({ page, newUser }) => {
  await setUp(page, newUser());

  // Create a set, then open Create set again: the form is empty.
  await page.getByRole("link", { name: "Create set" }).click();
  await field(page, "Title").fill("First");
  await field(page, "Term 1").fill("a");
  await field(page, "Definition 1").fill("b");
  await page.getByRole("button", { name: "Create set" }).click();
  await expect(page.getByRole("heading", { name: "First" })).toBeVisible();
  await page.goto("/library");
  await page.getByRole("link", { name: "Create set" }).click();
  await expect(page.getByRole("heading", { name: "Create set" })).toBeVisible();
  await expect(field(page, "Title")).toHaveValue("");
  await expect(field(page, "Term 1")).toHaveValue("");

  // Edit and save a set, rename it from the library menu, then edit again:
  // the editor shows the new title, not the one from the earlier visit.
  await page.goto("/library");
  await openSetMenuItem(page, "Numbers", "Edit");
  await field(page, "Definition 1").fill("Edited once");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/\/sets\/(?!new$)[^/]+$/);
  await page.goto("/library");
  await openSetMenuItem(page, "Numbers", "Rename");
  await field(page, "Title").fill("Numbers renamed");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(
    setRows(page).filter({ hasText: "Numbers renamed" }),
  ).toBeVisible();
  await openSetMenuItem(page, "Numbers renamed", "Edit");
  await expect(field(page, "Title")).toHaveValue("Numbers renamed");
  await expect(field(page, "Definition 1")).toHaveValue("Edited once");
});

test("another user's set can't be opened for editing", async ({
  page,
  browser,
  newUser,
}) => {
  await setUp(page, newUser());
  await openSetMenuItem(page, "Numbers", "Edit");
  await expect(page).toHaveURL(/\/sets\/[^/]+\/edit$/);
  const editUrl = page.url();

  // A second user, in their own browser context (separate cookies).
  const otherContext = await browser.newContext();
  try {
    const otherPage = await otherContext.newPage();
    const other = newUser();
    await signUp(otherPage, other);
    await expectSignedInAs(otherPage, other.name);
    await otherPage.goto(editUrl);
    await expect(
      otherPage
        .getByText("This page could not be found.")
        .filter({ visible: true }),
    ).toBeVisible();
    await expect(otherPage.locator('input[name="term"]')).toHaveCount(0);
  } finally {
    await otherContext.close();
  }
});
