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

const sidebarToggle = (page: Page) =>
  page.getByRole("button", { name: "Folders", exact: true });

/**
 * Show the library sidebar. On a phone it's a drawer behind a button (the
 * rest of the page is unusable while it's open, so close it again with
 * closeSidebar); on a wide screen it's always there and this does nothing.
 */
export async function openSidebar(page: Page) {
  const toggle = sidebarToggle(page);
  // A tap before the page has hydrated does nothing, and the button can be
  // replaced while the page settles, so look again each time until it takes.
  await expect(async () => {
    if (!(await toggle.isVisible())) return;
    const state = { timeout: 1000 };
    if ((await toggle.getAttribute("aria-expanded", state)) === "false") {
      await toggle.click({ timeout: 2000 });
    }
    await expect(toggle).toHaveAttribute("aria-expanded", "true", state);
  }).toPass();
  await expect(page.getByRole("complementary")).toBeVisible();
}

export async function closeSidebar(page: Page) {
  const toggle = sidebarToggle(page);
  if (
    (await toggle.isVisible()) &&
    (await toggle.getAttribute("aria-expanded")) === "true"
  ) {
    await page.getByRole("button", { name: "Close folders" }).click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
  }
}

/** The sidebar's folder links read like this (name then set count). */
export async function expectFolders(page: Page, texts: string[]) {
  await openSidebar(page);
  await expect(
    page.getByRole("navigation", { name: "Folders" }).getByRole("link"),
  ).toHaveText(texts);
  await closeSidebar(page);
}

/** The library sidebar shows this user as signed in. */
export async function expectUserInSidebar(page: Page, name: string) {
  await openSidebar(page);
  const sidebar = page.getByRole("complementary");
  await expect(sidebar.getByText("Signed in as")).toBeVisible();
  await expect(sidebar.getByText(name, { exact: true })).toBeVisible();
  await closeSidebar(page);
}

/** Landed on the "All sets" library page, signed in as this user. */
export async function expectSignedInAs(page: Page, name: string) {
  await expect(page).toHaveURL("/library");
  await expect(page.getByRole("heading", { name: "All sets" })).toBeVisible();
  await expectUserInSidebar(page, name);
}

/** On Learn, switches to typing the term (it starts with the definition). */
export async function answerWithTerm(page: Page) {
  // The box takes focus once the page is interactive.
  await expect(page.getByLabel("Type the definition")).toBeFocused();
  await page
    .getByRole("group", { name: "Answer with" })
    .getByText("Term", { exact: true })
    .click();
  await expect(page.getByLabel("Type the term")).toBeVisible();
}
