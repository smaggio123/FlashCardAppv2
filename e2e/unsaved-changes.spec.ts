import type { Page } from "@playwright/test";
import { addLibrary } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, signUp } from "./helpers";

/** Answers the next confirm box, and gives back what it asked. */
function answerNext(page: Page, leave: boolean) {
  return new Promise<string>((resolve) => {
    page.once("dialog", async (dialog) => {
      const message = dialog.message();
      await (leave ? dialog.accept() : dialog.dismiss());
      resolve(message);
    });
  });
}

test.beforeEach(async ({ page, newUser }) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "Words", pairs: 2 }] },
  ]);
  await page.reload();
});

test("leaving a changed set asks first", async ({ page }) => {
  await page.getByRole("link", { name: "Words" }).click();
  await page.getByRole("link", { name: "Edit" }).click();
  const title = page.getByLabel("Title");
  await expect(title).toHaveValue("Words");
  const editUrl = page.url();
  await title.fill("Changed");

  // A link: staying keeps the changes.
  let asked = answerNext(page, false);
  await page.getByRole("link", { name: "Cancel" }).click();
  expect(await asked).toContain("Leave without saving?");
  await expect(page).toHaveURL(editUrl);
  await expect(title).toHaveValue("Changed");

  // Back: the same.
  asked = answerNext(page, false);
  await page.evaluate(() => history.back());
  await asked;
  await expect(page).toHaveURL(editUrl);
  await expect(title).toHaveValue("Changed");

  // Leaving by Back drops them.
  asked = answerNext(page, true);
  await page.evaluate(() => history.back());
  await asked;
  await expect(page).not.toHaveURL(editUrl);
  await expect(page.getByRole("heading", { name: "Words" })).toBeVisible();
  await page.getByRole("link", { name: "Edit" }).click();
  await expect(title).toHaveValue("Words");
});

test("a refresh asks only while there are changes", async ({ page }) => {
  let asked = 0;
  page.on("dialog", async (dialog) => {
    expect(dialog.type()).toBe("beforeunload");
    asked++;
    await dialog.accept();
  });
  await page.goto("/sets/new");
  const title = page.getByLabel("Title");
  await title.click();
  await page.reload();
  expect(asked).toBe(0);

  // Typing before the page is interactive again would go unnoticed.
  await page.waitForLoadState("networkidle");
  await title.pressSequentially("Draft");
  await page.reload();
  await expect.poll(() => asked).toBe(1);
});

test("saving and unchanged forms leave without asking", async ({ page }) => {
  page.on("dialog", (dialog) => {
    throw new Error("Asked: " + dialog.message());
  });
  await page.getByRole("link", { name: "Words" }).click();
  await page.getByRole("link", { name: "Edit" }).click();
  await page.getByRole("link", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "All sets" })).toBeHidden();

  await page.goto("/sets/new");
  await page.getByLabel("Title").fill("Saved");
  await page.getByLabel("Term 1", { exact: true }).fill("one");
  await page.getByLabel("Definition 1").fill("uno");
  await page.getByRole("button", { name: "Create set" }).click();
  await expect(page.getByRole("heading", { name: "Saved" })).toBeVisible();
});
