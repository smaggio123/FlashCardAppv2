import { expect, test } from "@playwright/test";

test("logged-out home page links to sign up and log in", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Flashcards" })).toBeVisible();

  await page.getByRole("link", { name: "Log in" }).click();
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();

  await page.getByRole("link", { name: "Sign up" }).click();
  await expect(page.getByRole("heading", { name: "Sign up" })).toBeVisible();
});
