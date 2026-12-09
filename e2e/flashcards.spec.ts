import type { Page } from "@playwright/test";
import { addLibrary, getSetId } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, signUp, type User } from "./helpers";

/** The card, by what it shows: e.g. card(page, "Term", "Term 2"). */
const card = (page: Page, side: "Term" | "Definition", text: string) =>
  page.getByRole("button", { name: `${side}: ${text}. Click to flip.` });

const position = (page: Page) => page.getByText(/^Card \d+ of \d+$/);

async function openFlashcards(page: Page, user: User, pairs: number) {
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "Deck", pairs }] },
  ]);
  const setId = await getSetId(user.email, "Deck");
  await page.goto(`/sets/${setId}`);
  await page
    .getByRole("navigation", { name: "Study modes" })
    .getByRole("link", { name: "Flashcards" })
    .click();
  await expect(page).toHaveURL(`/sets/${setId}/study/flashcards`);
  await expect(card(page, "Term", "Term 1")).toBeVisible();
  return setId;
}

test("space flips and arrow keys move between cards", async ({
  page,
  newUser,
}) => {
  await openFlashcards(page, newUser(), 3);
  await expect(position(page)).toHaveText("Card 1 of 3");

  // Space (with nothing focused) flips the card, and flips it back.
  await page.keyboard.press("Space");
  await expect(card(page, "Definition", "Definition 1")).toBeVisible();
  await page.keyboard.press("Space");
  await expect(card(page, "Term", "Term 1")).toBeVisible();

  // → moves on, and the next card starts term-side up.
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await expect(position(page)).toHaveText("Card 2 of 3");
  await expect(card(page, "Term", "Term 2")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(card(page, "Term", "Term 3")).toBeVisible();

  // → on the last card stays put; ← goes back.
  await page.keyboard.press("ArrowRight");
  await expect(position(page)).toHaveText("Card 3 of 3");
  await page.keyboard.press("ArrowLeft");
  await expect(card(page, "Term", "Term 2")).toBeVisible();

  // Space doesn't scroll the page.
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("clicking the card and the buttons", async ({ page, newUser }) => {
  await openFlashcards(page, newUser(), 2);
  const previous = page.getByRole("button", { name: "Previous" });

  await expect(previous).toBeDisabled();
  await card(page, "Term", "Term 1").click();
  await expect(card(page, "Definition", "Definition 1")).toBeVisible();

  // With the card focused, Space and Enter flip it once each (not twice).
  await page.keyboard.press("Space");
  await expect(card(page, "Term", "Term 1")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(card(page, "Definition", "Definition 1")).toBeVisible();

  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(card(page, "Term", "Term 2")).toBeVisible();
  await page.getByRole("button", { name: "Flip", exact: true }).click();
  await expect(card(page, "Definition", "Definition 2")).toBeVisible();

  // The last card offers Start over instead of Next.
  await expect(
    page.getByRole("button", { name: "Next", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(card(page, "Term", "Term 1")).toBeVisible();
  await expect(position(page)).toHaveText("Card 1 of 2");
  await expect(previous).toBeDisabled();
});

test("arrow keys also work after clicking a button", async ({
  page,
  newUser,
}) => {
  await openFlashcards(page, newUser(), 3);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(position(page)).toHaveText("Card 2 of 3");
  // Focus is on Next now; arrows still move the deck.
  await page.keyboard.press("ArrowRight");
  await expect(position(page)).toHaveText("Card 3 of 3");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(position(page)).toHaveText("Card 1 of 3");
});
