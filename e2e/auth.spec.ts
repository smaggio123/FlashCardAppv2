import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

type User = { name: string; email: string; password: string };

// Next keeps recently visited pages mounted but hidden, so the login and
// sign-up forms can both be in the DOM. getByRole skips hidden elements on
// its own; label and text lookups need to be told to.
const field = (page: Page, label: string) =>
  page.getByLabel(label, { exact: true }).filter({ visible: true });
const text = (page: Page, value: string) =>
  page.getByText(value, { exact: true }).filter({ visible: true });

async function signUp(page: Page, user: User, confirm = user.password) {
  await page.goto("/signup");
  await field(page, "Name (optional)").fill(user.name);
  await field(page, "Email").fill(user.email);
  await field(page, "Password").fill(user.password);
  await field(page, "Confirm password").fill(confirm);
  await page.getByRole("button", { name: "Create account" }).click();
}

async function logIn(page: Page, email: string, password: string) {
  await field(page, "Email").fill(email);
  await field(page, "Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

async function expectSignedInAs(page: Page, name: string) {
  await expect(page).toHaveURL("/library");
  await expect(
    page.getByRole("heading", { name: "Your library" }),
  ).toBeVisible();
  await expect(text(page, `Signed in as ${name}`)).toBeVisible();
}

const WRONG_LOGIN = "Wrong email or password.";

const loginUrl = (callbackUrl: string) =>
  `/login?${new URLSearchParams({ callbackUrl })}`;

test("sign up, log out, and log back in", async ({ page, newUser }) => {
  const user = newUser();

  await signUp(page, user);
  await expectSignedInAs(page, user.name);

  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/login");
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();

  await logIn(page, user.email, user.password);
  await expectSignedInAs(page, user.name);
});

test("logged-out visitors are sent to login and brought back afterwards", async ({
  page,
  context,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await context.clearCookies();

  await page.goto("/library?tab=recent");
  await expect(page).toHaveURL(loginUrl("/library?tab=recent"));

  await logIn(page, user.email, user.password);
  await expect(page).toHaveURL("/library?tab=recent");
  await expect(text(page, `Signed in as ${user.name}`)).toBeVisible();
});

test("a wrong password is rejected", async ({ page, context, newUser }) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await context.clearCookies();

  await page.goto("/login");
  await logIn(page, user.email, "not-the-password");

  await expect(text(page, WRONG_LOGIN)).toBeVisible();
  await expect(page).toHaveURL("/login");
  await expect(field(page, "Email")).toHaveValue(user.email);
  await expect(field(page, "Password")).toHaveValue("");

  // Still logged out.
  await page.goto("/library");
  await expect(page).toHaveURL(loginUrl("/library"));
});

test("an unknown email gets the same message as a wrong password", async ({
  page,
  newUser,
}) => {
  await page.goto("/login");
  await logIn(page, newUser().email, "whatever-password");
  await expect(text(page, WRONG_LOGIN)).toBeVisible();
});

test("sign-up shows validation errors and rejects a taken email", async ({
  page,
  context,
  newUser,
}) => {
  const user = newUser();

  await signUp(page, { ...user, password: "short" }, "different");
  await expect(text(page, "Use at least 8 characters.")).toBeVisible();
  await expect(text(page, "Passwords don't match.")).toBeVisible();
  await expect(page).toHaveURL("/signup");

  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await context.clearCookies();

  await signUp(page, { ...user, email: user.email.toUpperCase() });
  await expect(
    text(page, "An account with this email already exists."),
  ).toBeVisible();
  await expect(page).toHaveURL("/signup");
});

test("signed-in users skip the home, login and sign-up pages", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);

  for (const path of ["/", "/login", "/signup"]) {
    await page.goto(path);
    await expect(page).toHaveURL("/library");
  }
});

test("after logging out, the old session cookie no longer works", async ({
  page,
  context,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  const sessionCookie = (await context.cookies()).find(
    (cookie) => cookie.name === "authjs.session-token",
  );
  expect(sessionCookie).toBeDefined();

  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL("/login");

  // Put the old cookie back, as someone who copied it might.
  await context.addCookies([sessionCookie!]);
  await page.goto("/library");
  await expect(page).toHaveURL(loginUrl("/library"));
});
