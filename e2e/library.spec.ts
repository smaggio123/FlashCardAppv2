import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { E2E_EMAIL_DOMAIN } from "./cleanup";
import { addLibrary, createUserDirectly } from "./db";
import { expect, test } from "./fixtures";
import {
  closeSidebar,
  expectFolders,
  expectSignedInAs,
  openSidebar,
  signUp,
  text,
} from "./helpers";

const setRows = (page: Page) =>
  page.getByRole("list", { name: "Sets" }).getByRole("listitem");

test("a new user sees an empty library", async ({ page, newUser }) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);

  await expectFolders(page, ["All0", "My sets0"]);
  await expect(text(page, "No sets yet.")).toBeVisible();
});

test("the library lists folders in the sidebar and sets in the main area", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  const folderIds = await addLibrary(user.email, [
    {
      name: "Languages",
      sets: [
        { title: "French basics", pairs: 5 },
        { title: "Spanish numbers", pairs: 1 },
      ],
    },
    { name: "Science", sets: [{ title: "Chemical elements", pairs: 6 }] },
  ]);
  await page.reload();

  // Sidebar: "All" plus each folder, alphabetically, with set counts.
  await expectFolders(page, ["All3", "Languages2", "My sets0", "Science1"]);
  await openSidebar(page);
  await expect(page.getByRole("link", { name: /^All/ })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await closeSidebar(page);

  // "All sets" shows every set with its term count and folder.
  await expect(setRows(page)).toHaveCount(3);
  await expect(
    setRows(page).filter({ hasText: "French basics" }),
  ).toContainText("5 terms · Languages");
  await expect(
    setRows(page).filter({ hasText: "Spanish numbers" }),
  ).toContainText("1 term · Languages");

  // Top bar from the wireframe: search and the link to create a set.
  await expect(
    page.getByRole("searchbox", { name: "Search sets" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Create set" })).toBeVisible();

  // Picking a folder shows only its sets.
  await openSidebar(page);
  await page.getByRole("link", { name: /^Languages/ }).click();
  await expect(page).toHaveURL(`/library/folders/${folderIds.Languages}`);
  await expect(page.getByRole("heading", { name: "Languages" })).toBeVisible();
  await expect(setRows(page)).toHaveCount(2);
  await expect(setRows(page)).toContainText([
    "French basics",
    "Spanish numbers",
  ]);
  await openSidebar(page);
  await expect(page.getByRole("link", { name: /^Languages/ })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("another user's folder shows the not-found page", async ({
  page,
  newUser,
}) => {
  const other = await createUserDirectly(
    `other-${randomUUID().slice(0, 8)}@${E2E_EMAIL_DOMAIN}`,
  );
  const { Private: privateFolderId } = await addLibrary(other.email, [
    { name: "Private", sets: [{ title: "Secret set", pairs: 2 }] },
  ]);

  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);

  // The folder is looked up inside <Suspense>, after the page has started
  // streaming with a 200, so Next shows the not-found page and marks it
  // noindex rather than changing the status code.
  await page.goto(`/library/folders/${privateFolderId}`);
  await expect(text(page, "This page could not be found.")).toBeVisible();
  await expect(
    page.locator('meta[name="robots"][content*="noindex"]').first(),
  ).toBeAttached();
  await expect(page.getByText("Secret set")).toHaveCount(0);
});

test("All sets lists the last opened set first", async ({ page, newUser }) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    {
      name: "Languages",
      sets: [
        { title: "Opened later", pairs: 1 },
        { title: "Newest", pairs: 1 },
      ],
    },
  ]);
  await page.reload();
  await expect(setRows(page)).toHaveText([/Newest/, /Opened later/]);

  // Opening a set (the save runs in the background), then Back.
  const saved = page.waitForResponse((r) => r.request().method() === "POST");
  await page.getByRole("link", { name: "Opened later" }).click();
  await expect(
    page.getByRole("heading", { name: "Opened later" }),
  ).toBeVisible();
  await saved;
  await page.goBack();
  await expect(setRows(page)).toHaveText([/Opened later/, /Newest/]);
});
