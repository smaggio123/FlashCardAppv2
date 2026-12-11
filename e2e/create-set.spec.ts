import type { Page } from "@playwright/test";
import { addLibrary, getSetByTitle, removeFolders } from "./db";
import { expect, test } from "./fixtures";
import {
  expectSignedInAs,
  field,
  openSidebar,
  signUp,
  type User,
} from "./helpers";

const setRows = (page: Page) =>
  page.getByRole("list", { name: "Sets" }).getByRole("listitem");
const termRows = (page: Page) =>
  page.getByRole("list", { name: "Terms" }).getByRole("listitem");

async function fillRow(
  page: Page,
  n: number,
  term: string,
  definition: string,
) {
  await field(page, `Term ${n}`).fill(term);
  await field(page, `Definition ${n}`).fill(definition);
}

async function signUpWithFolders(page: Page, user: User) {
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  const ids = await addLibrary(user.email, [
    { name: "Languages", sets: [] },
    { name: "Science", sets: [] },
  ]);
  await page.reload();
  return ids;
}

test("a set with 3 pairs saves and reloads with the same content", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  const folderIds = await signUpWithFolders(page, user);

  // Starting from a folder preselects it.
  await openSidebar(page);
  await page.getByRole("link", { name: /^Science/ }).click();
  await expect(page.getByRole("heading", { name: "Science" })).toBeVisible();
  await page.getByRole("link", { name: "Create set" }).click();
  await expect(page).toHaveURL(`/sets/new?folder=${folderIds.Science}`);
  await expect(field(page, "Folder")).toHaveValue(folderIds.Science);

  await field(page, "Title").fill("Planets");
  await expect(termRows(page)).toHaveCount(3);
  await fillRow(page, 1, "Mercury", "Closest planet to the Sun");
  await fillRow(page, 2, "Venus", "Hottest planet");
  await fillRow(page, 3, "Earth", "Our home\nThird from the Sun");
  await page.getByRole("button", { name: "Create set" }).click();

  // Saving opens the new set's overview, which links back to its folder.
  await expect(page).toHaveURL(/\/sets\/(?!new$)[^/]+$/);
  await expect(page.getByRole("heading", { name: "Planets" })).toBeVisible();
  await expect(
    page.getByRole("list", { name: "Terms" }).getByRole("listitem"),
  ).toHaveCount(3);
  await page
    .getByRole("link", { name: "Science" })
    .filter({ visible: true })
    .click();
  await expect(page).toHaveURL(`/library/folders/${folderIds.Science}`);
  await expect(setRows(page)).toHaveText([/Planets\s*3 terms/]);

  expect(await getSetByTitle(user.email, "Planets")).toEqual({
    folder: "Science",
    pairs: [
      { term: "Mercury", definition: "Closest planet to the Sun" },
      { term: "Venus", definition: "Hottest planet" },
      { term: "Earth", definition: "Our home\nThird from the Sun" },
    ],
  });
});

test("adding and removing rows, and fixing errors before saving", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUpWithFolders(page, user);
  await page.getByRole("link", { name: "Create set" }).click();
  await expect(page).toHaveURL("/sets/new");
  await expect(field(page, "Folder")).toHaveValue(/.+/);

  // Nothing filled in: every problem is reported, nothing is saved.
  await page.getByRole("button", { name: "Create set" }).click();
  // (Next's route announcer is also role="alert", so match by text.)
  await expect(
    page.getByText("Add at least one term and definition.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Enter a title.")).toBeVisible();

  // Add term appends a row and puts the cursor in it.
  await page.getByRole("button", { name: "Add term" }).click();
  await expect(termRows(page)).toHaveCount(4);
  await expect(field(page, "Term 4")).toBeFocused();

  await field(page, "Title").fill("Numbers");
  await fillRow(page, 1, "un", "one");
  await field(page, "Term 2").fill("deux"); // no definition
  await fillRow(page, 4, "trois", "three");
  await page.getByRole("button", { name: "Create set" }).click();

  // The half-filled row is flagged; the typed text and title stay.
  await expect(termRows(page).nth(1)).toContainText(
    "Add a definition, or clear this row.",
  );
  await expect(field(page, "Title")).toHaveValue("Numbers");
  await expect(field(page, "Term 1")).toHaveValue("un");

  // Removing the row above keeps the error on the right row.
  await page.getByRole("button", { name: "Remove row 1" }).click();
  await expect(termRows(page)).toHaveCount(3);
  await expect(termRows(page).nth(0)).toContainText(
    "Add a definition, or clear this row.",
  );
  await field(page, "Definition 1").fill("two");
  await page.getByRole("button", { name: "Create set" }).click();

  await expect(page).toHaveURL(/\/sets\/(?!new$)[^/]+$/);
  expect((await getSetByTitle(user.email, "Numbers"))?.pairs).toEqual([
    { term: "deux", definition: "two" },
    { term: "trois", definition: "three" },
  ]);
});

test("a new user can save a set straight away", async ({ page, newUser }) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);

  await page.getByRole("link", { name: "Create set" }).click();
  await expect(field(page, "Folder")).toContainText("My sets");
  await field(page, "Title").fill("First set");
  await field(page, "Term 1").fill("one");
  await field(page, "Definition 1").fill("uno");
  await page.getByRole("button", { name: "Create set" }).click();
  await expect(page.getByRole("heading", { name: "First set" })).toBeVisible();
  expect((await getSetByTitle(user.email, "First set"))?.folder).toBe(
    "My sets",
  );
});

test("a folder can be made from the create page, keeping the draft", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  // An account from before default folders, with none at all.
  await removeFolders(user.email);

  await page.goto("/sets/new");
  await expect(field(page, "Folder")).toContainText("No folders yet");
  await field(page, "Title").fill("Drafted");
  await field(page, "Term 1").fill("one");
  await field(page, "Definition 1").fill("uno");

  await page.getByRole("button", { name: "New folder" }).click();
  const dialog = page.getByRole("dialog", { name: "New folder" });
  await field(page, "Folder name").fill("Fresh");
  await dialog.getByRole("button", { name: "Create folder" }).click();
  await expect(dialog).toBeHidden();

  // Still on the form, with the new folder chosen and nothing lost.
  await expect(page).toHaveURL("/sets/new");
  await expect(field(page, "Folder").locator("option:checked")).toHaveText(
    "Fresh",
  );
  await expect(field(page, "Title")).toHaveValue("Drafted");
  await expect(field(page, "Term 1")).toHaveValue("one");

  await page.getByRole("button", { name: "Create set" }).click();
  await expect(page.getByRole("heading", { name: "Drafted" })).toBeVisible();
  expect((await getSetByTitle(user.email, "Drafted"))?.folder).toBe("Fresh");
});

test("Create set preselects the folder open at the time, each time", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  const ids = await addLibrary(user.email, [
    { name: "Languages", sets: [] },
    { name: "Science", sets: [] },
  ]);
  await page.reload();
  const create = page.getByRole("link", { name: "Create set", exact: true });
  const chosen = field(page, "Folder").locator("option:checked");
  const backToLibrary = async () => {
    await page.getByRole("link", { name: "Library" }).click();
    await expect(page.getByRole("heading", { name: "All sets" })).toBeVisible();
  };
  const openFolder = async (name: string) => {
    await openSidebar(page);
    await page.getByRole("link", { name: new RegExp(`^${name}`) }).click();
    await expect(page.getByRole("heading", { name })).toBeVisible();
  };

  // Moving between pages inside the app, so Next keeps the form around.
  await openFolder("Languages");
  await create.click();
  await expect(chosen).toHaveText("Languages");
  await field(page, "Title").fill("Draft");
  page.once("dialog", (dialog) => dialog.accept());
  await backToLibrary();

  await openFolder("Science");
  await create.click();
  await expect(chosen).toHaveText("Science");
  // The draft was discarded on leaving.
  await expect(field(page, "Title")).toHaveValue("");

  // A folder picked by hand doesn't carry over to the next visit either.
  await field(page, "Folder").selectOption(ids.Languages);
  await backToLibrary();
  await openFolder("Science");
  await create.click();
  await expect(chosen).toHaveText("Science");
});
