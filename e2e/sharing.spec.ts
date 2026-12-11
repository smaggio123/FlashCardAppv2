import type { Page } from "@playwright/test";
import { addLibrary, getSetId } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, logIn, signUp, type User } from "./helpers";

async function ownerWithSet(page: Page, user: User) {
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "Shared deck", pairs: 3 }] },
  ]);
  await page.reload();
  return getSetId(user.email, "Shared deck");
}

const signOut = async (page: Page) => {
  await page.context().clearCookies();
};

test("a shared set can be viewed and studied by a visitor, and copied by another user", async ({
  page,
  newUser,
}) => {
  const owner = newUser();
  const other = newUser();
  const setId = await ownerWithSet(page, owner);

  // Private to start with: the visitor is sent to log in.
  await signOut(page);
  await page.goto(`/sets/${setId}`);
  await expect(page).toHaveURL(/\/login\?callbackUrl=/);

  // The owner shares it from the library's set menu.
  await logIn(page, owner.email, owner.password);
  await expect(page).toHaveURL(`/sets/${setId}`);
  await page.goto("/library");
  await page.getByRole("button", { name: "Actions for Shared deck" }).click();
  await page.getByRole("menuitem", { name: "Share" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("This set is private");
  await dialog.getByRole("button", { name: "Share and copy link" }).click();
  await expect(dialog).toContainText("This set is public");
  const link = await dialog.getByLabel("Link").inputValue();
  expect(link).toContain(`/sets/${setId}`);

  // A visitor can view and study it, but not change it.
  await signOut(page);
  await page.goto(link);
  await expect(
    page.getByRole("heading", { name: "Shared deck" }),
  ).toBeVisible();
  await expect(page.getByRole("list", { name: "Terms" })).toContainText(
    "Definition 3",
  );
  for (const name of ["Edit", "Delete set", "Share"]) {
    await expect(page.getByRole("button", { name, exact: true })).toHaveCount(
      0,
    );
  }
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Log in to save a copy" }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Study modes" })
    .getByRole("link", { name: "Written" })
    .click();
  await expect(page.getByLabel("Type the definition")).toBeFocused();
  await page.keyboard.type("definition 1");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main").getByRole("status")).toHaveText(
    "Correct!",
  );
  await page.goto(`/sets/${setId}/study/test`);
  await expect(page.getByRole("button", { name: "Start test" })).toBeVisible();
  await page.goto(`/sets/${setId}/edit`);
  await expect(page).toHaveURL(/\/login\?callbackUrl=/);

  // Another user saves their own copy.
  await page.goto("/signup");
  await signUp(page, other);
  await expectSignedInAs(page, other.name);
  await page.goto(link);
  await page.getByRole("button", { name: "Save a copy" }).click();
  await expect(page).not.toHaveURL(link);
  await expect(page.getByText("3 terms · Private")).toBeVisible();
  expect(await getSetId(other.email, "Shared deck")).not.toBe(setId);

  // Made private again, it's gone for everyone else.
  await signOut(page);
  await page.goto("/login");
  await logIn(page, owner.email, owner.password);
  await expectSignedInAs(page, owner.name);
  await page.goto(link);
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await dialog.getByRole("button", { name: "Make private" }).click();
  await expect(dialog).toContainText("This set is private");
  await signOut(page);
  await page.goto(link);
  await expect(page).toHaveURL(/\/login\?callbackUrl=/);
});
