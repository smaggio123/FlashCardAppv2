import { addLibrary, getSetId } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, signUp } from "./helpers";

// Matches HIDE_MS in src/lib/study/copy-area.ts.
const HIDE_MS = 1500;

test("one full cycle: the term hides while typing, shows after a pause, and turns green when right", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  // A fake clock, so the timer can be stepped through instead of waited on.
  await page.clock.install();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "Deck", pairs: 2 }] },
  ]);
  const setId = await getSetId(user.email, "Deck");
  await page.goto(`/sets/${setId}`);
  await page
    .getByRole("navigation", { name: "Study modes" })
    .getByRole("link", { name: "Copy Area" })
    .click();
  await expect(page).toHaveURL(`/sets/${setId}/study/copy-area`);

  const card = page.getByRole("region", { name: "Term" });
  const term = card.getByText("Term 1", { exact: true });
  const hiddenNote = card.getByText("Hidden while you type");
  const box = page.getByLabel("Type the term");

  // Shown until typing starts.
  await expect(term).toBeVisible();
  await expect(card).toContainText("Definition 1");
  await expect(box).toBeFocused();

  // Typing hides it.
  await page.keyboard.type("Te");
  await expect(term).toBeHidden();
  await expect(hiddenNote).toBeVisible();

  // Each keystroke restarts the timer: still hidden after the first
  // deadline has passed.
  await page.clock.runFor(HIDE_MS - 500);
  await page.keyboard.type("r");
  await page.clock.runFor(HIDE_MS - 500);
  await expect(term).toBeHidden();

  // A pause with no typing shows it again.
  await page.clock.runFor(600);
  await expect(term).toBeVisible();
  await expect(hiddenNote).toHaveCount(0);

  // Finishing it correctly (case doesn't matter) turns the border green
  // and keeps the term showing.
  await page.keyboard.type("M 1");
  await expect(box).toHaveClass(/border-green-600/);
  await expect(page.getByRole("main").getByRole("status")).toHaveText(
    "Correct!",
  );
  await expect(term).toBeVisible();
  await page.clock.runFor(HIDE_MS * 2);
  await expect(term).toBeVisible();

  // Enter moves on to a fresh card.
  await expect(
    page.getByRole("button", { name: "Next", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Card 2 of 2")).toBeVisible();
  await expect(card.getByText("Term 2", { exact: true })).toBeVisible();
  await expect(box).toHaveValue("");
  await expect(box).not.toHaveClass(/border-green-600/);
  await expect(box).toBeFocused();

  await page.keyboard.type("Term 2");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.getByText("You copied all 2 terms.")).toBeVisible();
});
