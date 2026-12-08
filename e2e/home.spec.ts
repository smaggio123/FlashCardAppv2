import { expect, test } from "@playwright/test";

// Placeholder e2e test (plan step 0.3). Proves Playwright can drive the app.
test("home page shows a toast when the test button is clicked", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Flashcards" })).toBeVisible();

  await page.getByRole("button", { name: "Test button" }).click();
  await expect(page.getByText("shadcn/ui works")).toBeVisible();
});
