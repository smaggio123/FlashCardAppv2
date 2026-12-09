import type { Page } from "@playwright/test";
import { addLibrary } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, field, signUp, text } from "./helpers";

const sidebarLinks = (page: Page) =>
  page.getByRole("navigation", { name: "Folders" }).getByRole("link");
const folderMenu = (page: Page, name: string) =>
  page.getByRole("button", { name: `Actions for folder ${name}` });

test("create, rename and delete a folder", async ({ page, newUser }) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);

  // Create: a blank name is rejected, then the new folder opens.
  await page.getByRole("button", { name: "New folder" }).click();
  const dialog = page.getByRole("dialog", { name: "New folder" });
  await dialog.getByRole("button", { name: "Create folder" }).click();
  await expect(dialog.getByText("Enter a folder name.")).toBeVisible();
  await field(page, "Folder name").fill("  History  ");
  await dialog.getByRole("button", { name: "Create folder" }).click();

  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/library\/folders\/[^/]+$/);
  await expect(page.getByRole("heading", { name: "History" })).toBeVisible();
  await expect(sidebarLinks(page)).toHaveText(["All0", "History0"]);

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
  await expect(sidebarLinks(page)).toHaveText(["All0", "World history0"]);

  // Delete: back to All sets with the folder gone.
  await folderMenu(page, "World history").click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const deleteDialog = page.getByRole("dialog", {
    name: "Delete “World history”?",
  });
  await expect(deleteDialog).toContainText("The folder is empty.");
  await deleteDialog.getByRole("button", { name: "Delete folder" }).click();

  await expect(page).toHaveURL("/library");
  await expect(sidebarLinks(page)).toHaveText(["All0"]);
  await expect(text(page, "No folders yet.")).toBeVisible();
});

test("deleting a folder also deletes its sets, after confirming", async ({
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
  await expect(deleteDialog).toContainText(
    "This also deletes its 2 sets and all of their terms.",
  );
  await deleteDialog.getByRole("button", { name: "Cancel" }).click();
  await expect(deleteDialog).toBeHidden();
  await expect(sidebarLinks(page)).toHaveText([
    "All3",
    "Languages2",
    "Science1",
  ]);

  // Confirming removes the folder and its sets; the other folder stays.
  await folderMenu(page, "Languages").click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await deleteDialog.getByRole("button", { name: "Delete folder" }).click();

  await expect(page).toHaveURL("/library");
  await expect(sidebarLinks(page)).toHaveText(["All1", "Science1"]);
  await expect(
    page.getByRole("list", { name: "Sets" }).getByRole("listitem"),
  ).toHaveText([/Chemical elements/]);
});
