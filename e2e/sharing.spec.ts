import type { Page } from "@playwright/test";
import { addLibrary, getSetId } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, field, logIn, signUp, type User } from "./helpers";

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
  test.slow(); // a long story: owner, visitor and a second account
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
  const copy = dialog.getByRole("button", { name: "Copy link" });
  await expect(copy).toBeDisabled();
  // Making it public takes a second click, and can be backed out of.
  await dialog.getByRole("button", { name: "Make set public" }).click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toContainText("This set is private");
  await dialog.getByRole("button", { name: "Make set public" }).click();
  await dialog.getByRole("button", { name: "Make public" }).click();
  await expect(dialog).toContainText("This set is public");
  await expect(copy).toBeEnabled();
  const link = await dialog.getByLabel("Link").inputValue();
  const path = new URL(link).pathname;
  expect(path).toMatch(/^\/sets\/[0-9a-f]{32}$/);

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
  await page.goto(`${path}/study/test`);
  await expect(page.getByRole("button", { name: "Start test" })).toBeVisible();
  await page.goto(`${path}/edit`);
  await expect(page).toHaveURL(/\/login\?callbackUrl=/);

  // A visitor's Copy Area length stays in their browser.
  await page.goto(`${path}/study/copy-area`);
  const timer = page.getByRole("button", { name: /^Countdown:/ });
  await timer.click();
  await page.keyboard.type("9");
  await page.keyboard.press("Enter");
  await expect(timer).toHaveText("9");
  await page.reload();
  await expect(timer).toHaveText("9");

  // A visitor signs up from the set, comes back to it, and saves a copy.
  await page.goto(link);
  await page.getByRole("link", { name: "Log in to save a copy" }).click();
  await expect(page).toHaveURL(/\/login\?callbackUrl=/);
  await page.getByRole("main").getByRole("link", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/signup\?callbackUrl=/);
  await field(page, "Email").fill(other.email);
  await field(page, "Password").fill(other.password);
  await field(page, "Confirm password").fill(other.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(link);
  await page.getByRole("button", { name: "Save a copy" }).click();
  await expect(dialog.getByLabel("Title")).toHaveValue("Shared deck");
  await expect(dialog.getByLabel("Folder")).toContainText("My sets");
  await dialog.getByLabel("Title").fill("My own deck");
  await dialog.getByRole("button", { name: "Save copy" }).click();
  await expect(page).not.toHaveURL(link);
  await expect(page.getByText("3 terms · Private")).toBeVisible();
  expect(await getSetId(other.email, "My own deck")).not.toBe(setId);

  // Made private while someone has it open: they're told.
  const visitor = await page.context().browser()!.newContext();
  const theirs = await visitor.newPage();
  await theirs.goto(link);
  await expect(
    theirs.getByRole("heading", { name: "Shared deck" }),
  ).toBeVisible();

  await signOut(page);
  await page.goto("/login");
  await logIn(page, owner.email, owner.password);
  await expectSignedInAs(page, owner.name);
  await page.goto(`/sets/${setId}`);
  await page.getByRole("button", { name: "Share", exact: true }).click();
  await dialog.getByRole("button", { name: "Make private" }).click();
  await expect(dialog).toContainText("This set is private");

  await theirs.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(
    theirs.getByRole("heading", { name: "This set is no longer shared" }),
  ).toBeVisible();
  await visitor.close();

  // The old link stays dead, even once it's public again.
  await dialog.getByRole("button", { name: "Make set public" }).click();
  await dialog.getByRole("button", { name: "Make public" }).click();
  await expect(dialog).toContainText("This set is public");
  expect(await dialog.getByLabel("Link").inputValue()).not.toBe(link);
  await signOut(page);
  await page.goto(link);
  await expect(page).toHaveURL(/\/login\?callbackUrl=/);
});
