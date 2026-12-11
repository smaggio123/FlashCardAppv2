import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const dark = (page: Page) => page.locator('html[data-theme="dark"]');

test.use({ colorScheme: "dark" });

test("follows the system, and the switch overrides it for good", async ({
  page,
}) => {
  await page.goto("/login");
  await expect(dark(page)).toHaveCount(1);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(dark(page)).toHaveCount(0);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(dark(page)).toHaveCount(1);

  await page.getByRole("button", { name: "Theme: System" }).click();
  await page.getByRole("menuitem", { name: "Light" }).click();
  await expect(dark(page)).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Theme: Light" }),
  ).toBeVisible();
  await expect(dark(page)).toHaveCount(0);

  await page.emulateMedia({ colorScheme: "light" });
  await page.getByRole("button", { name: "Theme: Light" }).click();
  await page.getByRole("menuitem", { name: "Dark" }).click();
  await page.goto("/signup");
  await expect(dark(page)).toHaveCount(1);
});
