import type { Page } from "@playwright/test";
import { addLibrary, countSetRows, getSetId } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, signUp, type User } from "./helpers";

const setRows = (page: Page) =>
  page.getByRole("list", { name: "Sets" }).getByRole("listitem");

async function setUp(page: Page, user: User) {
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  const folderIds = await addLibrary(user.email, [
    {
      name: "Languages",
      sets: [
        { title: "French basics", pairs: 4 },
        { title: "Spanish numbers", pairs: 3 },
      ],
    },
  ]);
  await page.reload();
  await expect(setRows(page)).toHaveCount(2);
  return {
    folderId: folderIds.Languages,
    french: await getSetId(user.email, "French basics"),
    spanish: await getSetId(user.email, "Spanish numbers"),
  };
}

test("deleting a set from the library removes it and its pairs", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  const ids = await setUp(page, user);
  expect(await countSetRows(ids.french)).toEqual({ sets: 1, pairs: 4 });

  await page.getByRole("button", { name: "Actions for French basics" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete “French basics”?" });
  await expect(dialog).toContainText(
    "This also deletes its 4 terms. This can't be undone.",
  );

  // Cancel keeps everything.
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  expect(await countSetRows(ids.french)).toEqual({ sets: 1, pairs: 4 });

  await page.getByRole("button", { name: "Actions for French basics" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await dialog.getByRole("button", { name: "Delete set" }).click();
  await expect(dialog).toBeHidden();
  await expect(setRows(page)).toHaveText([/Spanish numbers/]);

  // Gone from the database: the set and all of its pairs. The other set
  // and its pairs are untouched.
  expect(await countSetRows(ids.french)).toEqual({ sets: 0, pairs: 0 });
  expect(await countSetRows(ids.spanish)).toEqual({ sets: 1, pairs: 3 });

  // And it stays gone after a reload.
  await page.reload();
  await expect(setRows(page)).toHaveText([/Spanish numbers/]);
});

test("deleting a set from its edit page goes back to its folder", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  const ids = await setUp(page, user);

  await page.goto(`/sets/${ids.spanish}/edit`);
  await page.getByRole("button", { name: "Delete set" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Delete “Spanish numbers”?",
  });
  await expect(dialog).toContainText("This also deletes its 3 terms.");
  await dialog.getByRole("button", { name: "Delete set" }).click();

  await expect(page).toHaveURL(`/library/folders/${ids.folderId}`);
  await expect(setRows(page)).toHaveText([/French basics/]);
  expect(await countSetRows(ids.spanish)).toEqual({ sets: 0, pairs: 0 });
  expect(await countSetRows(ids.french)).toEqual({ sets: 1, pairs: 4 });

  // The edit page for the deleted set is now a not-found page.
  await page.goto(`/sets/${ids.spanish}/edit`);
  await expect(
    page.getByText("This page could not be found.").filter({ visible: true }),
  ).toBeVisible();
});
