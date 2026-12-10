import type { Page } from "@playwright/test";
import { addLibrary } from "./db";
import { expect, test } from "./fixtures";
import {
  expectFolders,
  expectSignedInAs,
  field,
  openSidebar,
  signUp,
} from "./helpers";

const folderMenu = (page: Page, name: string) =>
  page.getByRole("button", { name: `Actions for folder ${name}` });

test("create, rename and delete a folder", async ({ page, newUser }) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);

  // Create: a blank name is rejected, then the new folder opens.
  await openSidebar(page);
  await page.getByRole("button", { name: "New folder" }).click();
  const dialog = page.getByRole("dialog", { name: "New folder" });
  await dialog.getByRole("button", { name: "Create folder" }).click();
  await expect(dialog.getByText("Enter a folder name.")).toBeVisible();
  await field(page, "Folder name").fill("  History  ");
  await dialog.getByRole("button", { name: "Create folder" }).click();

  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/library\/folders\/[^/]+$/);
  await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
  await expectFolders(page, ["All0", "History0", "My sets0"]);

  // Rename: the heading and sidebar both update.
  await folderMenu(page, "History").click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const renameDialog = page.getByRole("dialog", { name: "Rename folder" });
  await expect(field(page, "Folder name")).toHaveValue("History");
  await field(page, "Folder name").fill("World history");
  await renameDialog.getByRole("button", { name: "Save" }).click();

  await expect(renameDialog).toBeHidden();
  await expect(
    page.getByRole("heading", { name: "World history" }),
  ).toBeVisible();
  await expectFolders(page, ["All0", "My sets0", "World history0"]);

  // Delete: back to All sets with the folder gone.
  await folderMenu(page, "World history").click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const deleteDialog = page.getByRole("dialog", {
    name: "Delete “World history”?",
  });
  await expect(deleteDialog).toContainText("The folder is empty.");
  await deleteDialog.getByRole("button", { name: "Delete folder" }).click();

  await expect(page).toHaveURL("/library");
  await expectFolders(page, ["All0", "My sets0"]);
});

test("deleting a folder moves or deletes each of its sets", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  const ids = await addLibrary(user.email, [
    {
      name: "Languages",
      sets: [
        { title: "French basics", pairs: 3 },
        { title: "Spanish numbers", pairs: 2 },
      ],
    },
    { name: "Science", sets: [{ title: "Chemical elements", pairs: 4 }] },
  ]);
  await page.goto(`/library/folders/${ids.Languages}`);

  // Cancel leaves everything in place.
  await folderMenu(page, "Languages").click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const deleteDialog = page.getByRole("dialog", {
    name: "Delete “Languages”?",
  });
  // Each set is kept (moved to the default folder) unless chosen otherwise.
  await expect(deleteDialog).toContainText("2 sets will be moved.");
  await deleteDialog.getByRole("button", { name: "Cancel" }).click();
  await expect(deleteDialog).toBeHidden();
  await expectFolders(page, ["All3", "Languages2", "My sets0", "Science1"]);

  // Move one set and delete the other.
  await folderMenu(page, "Languages").click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const choice = (title: string) =>
    deleteDialog.getByLabel(`What to do with ${title}`);
  await choice("French basics").selectOption({ label: "Move to Science" });
  await choice("Spanish numbers").selectOption({ label: "Delete set" });
  await expect(deleteDialog).toContainText(
    "1 set will be moved, 1 set will be deleted.",
  );

  // A set's name opens it in a new tab, leaving the dialog where it was.
  const [tab] = await Promise.all([
    page.waitForEvent("popup"),
    deleteDialog.getByRole("link", { name: /French basics/ }).click(),
  ]);
  await expect(
    tab.getByRole("heading", { name: "French basics" }),
  ).toBeVisible();
  await tab.close();
  await deleteDialog.getByRole("button", { name: "Delete folder" }).click();

  await expect(page).toHaveURL("/library");
  await expectFolders(page, ["All2", "My sets0", "Science2"]);
  const left = page.getByRole("list", { name: "Sets" }).getByRole("listitem");
  await expect(left).toHaveCount(2);
  await expect(left.filter({ hasText: "French basics" })).toBeVisible();
  await expect(left.filter({ hasText: "Chemical elements" })).toBeVisible();
});

test("folder names must be unique, ignoring case", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  const ids = await addLibrary(user.email, [
    { name: "History", sets: [] },
    { name: "Science", sets: [] },
  ]);
  await page.goto(`/library/folders/${ids.Science}`);
  const taken = "You already have a folder with this name.";

  await openSidebar(page);
  await page.getByRole("button", { name: "New folder" }).click();
  const dialog = page.getByRole("dialog", { name: "New folder" });
  await field(page, "Folder name").fill("history");
  await dialog.getByRole("button", { name: "Create folder" }).click();
  await expect(dialog.getByText(taken)).toBeVisible();
  await expect(field(page, "Folder name")).toHaveValue("history");

  await page.goto(`/library/folders/${ids.Science}`);
  await folderMenu(page, "Science").click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const renameDialog = page.getByRole("dialog", { name: "Rename folder" });
  await field(page, "Folder name").fill("HISTORY");
  await renameDialog.getByRole("button", { name: "Save" }).click();
  await expect(renameDialog.getByText(taken)).toBeVisible();
});

test("the default folder can be renamed but not deleted", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);

  await openSidebar(page);
  await page.getByRole("link", { name: /^My sets/ }).click();
  await expect(page.getByRole("heading", { name: "My sets" })).toBeVisible();
  await folderMenu(page, "My sets").click();
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Delete" })).toHaveCount(0);
});

test("rename and delete a folder from the sidebar", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  const ids = await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "French basics", pairs: 3 }] },
    { name: "Science", sets: [] },
  ]);
  await page.goto(`/library/folders/${ids.Science}`);
  const options = (name: string) =>
    page.getByRole("button", { name: `Folder options for ${name}` });

  // Escape closes just the menu, not the drawer it's in.
  await openSidebar(page);
  await options("Languages").click();
  await expect(page.getByRole("menu")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("[role=menu]")).toHaveCount(0);
  // The drawer stayed open. Focus returns to the button a moment later;
  // opening again before then would close the menu straight away.
  await expect(options("Languages")).toBeFocused();

  await options("Languages").click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const renameDialog = page.getByRole("dialog", { name: "Rename folder" });
  await field(page, "Folder name").fill("Tongues");
  await renameDialog.getByRole("button", { name: "Save" }).click();
  await expect(renameDialog).toBeHidden();
  await expectFolders(page, ["All1", "My sets0", "Science0", "Tongues1"]);

  // The default folder only offers Rename.
  await openSidebar(page);
  await options("My sets").click();
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Delete" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("[role=menu]")).toHaveCount(0);

  // Deleting a folder you aren't looking at leaves you where you are.
  await options("Tongues").click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const deleteDialog = page.getByRole("dialog", { name: "Delete “Tongues”?" });
  await deleteDialog
    .getByLabel("What to do with French basics")
    .selectOption({ label: "Delete set" });
  await expect(deleteDialog).toContainText("1 set will be deleted.");
  await deleteDialog.getByRole("button", { name: "Delete folder" }).click();
  await expect(deleteDialog).toBeHidden();
  await expect(page).toHaveURL(`/library/folders/${ids.Science}`);
  await expectFolders(page, ["All0", "My sets0", "Science0"]);

  // Deleting the one on screen goes to All sets.
  await openSidebar(page);
  await options("Science").click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete folder" }).click();
  await expect(page).toHaveURL("/library");
  await expectFolders(page, ["All0", "My sets0"]);
});
