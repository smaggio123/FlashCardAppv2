import type { Page } from "@playwright/test";
import { addLibrary, getSetId } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, signUp } from "./helpers";

const setRows = (page: Page) =>
  page.getByRole("list", { name: "Sets" }).getByRole("listitem");

const MODES = [
  ["Flashcards", "flashcards", "5.1"],
  ["Learn", "learn", "5.2"],
  ["Copy Area", "copy-area", "5.4"],
  ["Written", "written", "5.3"],
  ["Matching", "matching", "5.5"],
  ["Test", "test", "6.1"],
] as const;

test("clicking a set opens its overview, which links to every study mode", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  const folderIds = await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "French basics", pairs: 3 }] },
  ]);
  const setId = await getSetId(user.email, "French basics");
  await page.reload();

  // Clicking anywhere on the row (not just the title) opens the overview.
  // (Bottom-left corner, by the term count: covered by the title link.)
  const row = setRows(page).first();
  const box = await row.boundingBox();
  await row.click({ position: { x: 20, y: (box?.height ?? 40) - 10 } });
  await expect(page).toHaveURL(`/sets/${setId}`);
  await expect(page).toHaveTitle("French basics · Flashcards");
  await expect(
    page.getByRole("heading", { level: 1, name: "French basics" }),
  ).toBeVisible();

  // The terms, in order.
  await expect(
    page.getByRole("list", { name: "Terms" }).getByRole("listitem"),
  ).toHaveText([
    /Term 1\s*Definition 1/,
    /Term 2\s*Definition 2/,
    /Term 3\s*Definition 3/,
  ]);

  // All six study modes, each linking to its own route.
  const modes = page.getByRole("navigation", { name: "Study modes" });
  await expect(modes.getByRole("link")).toHaveCount(MODES.length);
  for (const [name, slug] of MODES) {
    await expect(modes.getByRole("link", { name })).toHaveAttribute(
      "href",
      `/sets/${setId}/study/${slug}`,
    );
  }

  // A mode opens its (placeholder) page, which links back to the set.
  await modes.getByRole("link", { name: "Matching" }).click();
  await expect(page).toHaveURL(`/sets/${setId}/study/matching`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Matching" }),
  ).toBeVisible();
  await expect(page.getByText("plan step 5.5")).toBeVisible();
  await page
    .getByRole("link", { name: "French basics" })
    .filter({ visible: true })
    .click();
  await expect(page).toHaveURL(`/sets/${setId}`);

  // Edit goes to the editor; the folder link goes back to the library.
  await page
    .getByRole("link", { name: "Edit" })
    .filter({ visible: true })
    .click();
  await expect(page).toHaveURL(`/sets/${setId}/edit`);
  await page.goto(`/sets/${setId}`);
  await page
    .getByRole("link", { name: "Languages" })
    .filter({ visible: true })
    .click();
  await expect(page).toHaveURL(`/library/folders/${folderIds.Languages}`);
});

test("a set row's menu button opens the menu, not the overview", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "French basics", pairs: 1 }] },
  ]);
  await page.reload();

  // The row is a link, but its "…" button opens the menu instead.
  await page.getByRole("button", { name: "Actions for French basics" }).click();
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeVisible();
  await expect(page).toHaveURL("/library");
});

test("unknown study modes and other users' sets are not found", async ({
  page,
  browser,
  newUser,
}) => {
  const owner = newUser();
  await signUp(page, owner);
  await expectSignedInAs(page, owner.name);
  await addLibrary(owner.email, [
    { name: "Languages", sets: [{ title: "Private", pairs: 1 }] },
  ]);
  const setId = await getSetId(owner.email, "Private");
  const notFound = page
    .getByText("This page could not be found.")
    .filter({ visible: true });

  await page.goto(`/sets/${setId}/study/quiz`);
  await expect(notFound).toBeVisible();

  const context = await browser.newContext();
  const other = await context.newPage();
  const intruder = newUser();
  await signUp(other, intruder);
  await expectSignedInAs(other, intruder.name);
  for (const path of [`/sets/${setId}`, `/sets/${setId}/study/flashcards`]) {
    await other.goto(path);
    await expect(
      other
        .getByText("This page could not be found.")
        .filter({ visible: true }),
    ).toBeVisible();
    await expect(other.getByText("Term 1")).toHaveCount(0);
  }
  await context.close();
});
