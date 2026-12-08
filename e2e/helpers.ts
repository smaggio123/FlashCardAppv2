import type { Page } from "@playwright/test";
import { expect } from "./fixtures";

export type User = { name: string; email: string; password: string };

// Next keeps recently visited pages mounted but hidden, so the login and
// sign-up forms can both be in the DOM. getByRole skips hidden elements on
// its own; label and text lookups need to be told to.
export const field = (page: Page, label: string) =>
  page.getByLabel(label, { exact: true }).filter({ visible: true });
export const text = (page: Page, value: string) =>
  page.getByText(value, { exact: true }).filter({ visible: true });

export async function signUp(page: Page, user: User, confirm = user.password) {
  await page.goto("/signup");
  await field(page, "Name (optional)").fill(user.name);
  await field(page, "Email").fill(user.email);
  await field(page, "Password").fill(user.password);
  await field(page, "Confirm password").fill(confirm);
  await page.getByRole("button", { name: "Create account" }).click();
}

export async function logIn(page: Page, email: string, password: string) {
  await field(page, "Email").fill(email);
  await field(page, "Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

/** The library sidebar shows this user as signed in. */
export async function expectUserInSidebar(page: Page, name: string) {
  const sidebar = page.getByRole("complementary");
  await expect(sidebar.getByText("Signed in as")).toBeVisible();
  await expect(sidebar.getByText(name, { exact: true })).toBeVisible();
}

/** Landed on the "All sets" library page, signed in as this user. */
export async function expectSignedInAs(page: Page, name: string) {
  await expect(page).toHaveURL("/library");
  await expect(page.getByRole("heading", { name: "All sets" })).toBeVisible();
  await expectUserInSidebar(page, name);
}
