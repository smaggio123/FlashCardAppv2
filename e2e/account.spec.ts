import { addLibrary, getSetId, countSetRows } from "./db";
import { expect, test } from "./fixtures";
import {
  expectSignedInAs,
  field,
  logIn,
  openSidebar,
  signUp,
  text,
} from "./helpers";

test("repeated wrong passwords are refused, even the right one after", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await page.context().clearCookies();
  await page.goto("/login");

  for (let n = 0; n < 5; n++) {
    await logIn(page, user.email, "wrong password");
    await expect(text(page, "Wrong email or password.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Log in" })).toBeEnabled();
  }
  await logIn(page, user.email, user.password);
  await expect(
    text(page, "Too many attempts. Wait 15 minutes and try again."),
  ).toBeVisible();
  await expect(page).toHaveURL("/login");
});

test("change name and password, then delete the account", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "Doomed", pairs: 2 }] },
  ]);
  const setId = await getSetId(user.email, "Doomed");

  await openSidebar(page);
  await page.getByRole("link", { name: /Signed in as/ }).click();
  await expect(page).toHaveURL("/account");

  await field(page, "Name").fill("New Name");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByText("Name saved.")).toBeVisible();

  const newPassword = `${user.password}-changed`;
  const change = async (current: string) => {
    await field(page, "Current password").fill(current);
    await field(page, "New password").fill(newPassword);
    await field(page, "Confirm new password").fill(newPassword);
    await page.getByRole("button", { name: "Change password" }).click();
  };
  await change("not my password");
  await expect(
    page.getByText("That isn't your current password."),
  ).toBeVisible();
  await change(user.password);
  await expect(page.getByText(/^Password changed\./)).toBeVisible();

  // Still signed in here, and the new password is the one that works.
  await page.goto("/library");
  await expectSignedInAs(page, "New Name");
  await page.context().clearCookies();
  await page.goto("/login");
  await logIn(page, user.email, newPassword);
  await expectSignedInAs(page, "New Name");

  await page.goto("/account");
  await page.getByRole("button", { name: "Delete account" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete your account?" });
  await dialog.getByLabel("Your password").fill(user.password);
  await dialog.getByRole("button", { name: "Delete my account" }).click();
  await expect(
    dialog.getByText("That isn't your current password."),
  ).toBeVisible();
  await dialog.getByLabel("Your password").fill(newPassword);
  await dialog.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL("/signup");
  expect(await countSetRows(setId)).toEqual({ sets: 0, pairs: 0 });

  await page.goto("/login");
  await logIn(page, user.email, newPassword);
  await expect(text(page, "Wrong email or password.")).toBeVisible();
});
