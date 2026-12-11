import type { Page } from "@playwright/test";
import { addLibrary, getSetId } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, signUp, type User } from "./helpers";

const deck = (page: Page) => page.getByRole("region", { name: "Flashcards" });
const button = (page: Page, name: string) =>
  deck(page).getByRole("button", { name, exact: true });
const results = (page: Page) => deck(page).getByRole("status");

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
  await expect(card(page, "Term", "Term 1")).toBeVisible();
  // A key pressed before the page is interactive would be lost. The round is
  // stored as soon as it is.
  await page.waitForFunction(() =>
    Object.keys(sessionStorage).some((key) => key.startsWith("flashcards:")),
  );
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

  // The last card offers the results instead of Next.
  await expect(
    page.getByRole("button", { name: "Next", exact: true }),
  ).toHaveCount(0);
  await button(page, "See results").click();
  await expect(results(page)).toHaveText(
    "You got 0 of 2, missed 0 and left 2 unmarked.",
  );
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

test("a full round, then just the missed cards", async ({ page, newUser }) => {
  const setId = await openFlashcards(page, newUser(), 3);
  const answer = async (name: "Got it" | "Missed it") => {
    // The buttons show once the card has been turned.
    await expect(button(page, name)).toHaveCount(0);
    await button(page, "Flip").click();
    await button(page, name).click();
  };
  await answer("Got it");
  await answer("Missed it");
  await answer("Got it");
  await expect(results(page)).toHaveText("You got 2 of 3, missed 1.");
  const missed = deck(page).getByRole("list", { name: "Missed terms" });
  await expect(missed.getByRole("listitem")).toHaveText([/Term 2/]);

  // The results are still there after a reload and a visit elsewhere.
  await page.reload();
  await expect(results(page)).toHaveText("You got 2 of 3, missed 1.");
  await page.goto("/library");
  await page.goto(`/sets/${setId}`);

  await button(page, "Study missed (1)").click();
  await expect(position(page)).toHaveText("Card 1 of 1");
  await expect(card(page, "Term", "Term 2")).toBeVisible();
  await answer("Got it");
  await expect(results(page)).toHaveText("You got 1 of 1, missed 0.");

  await button(page, "Start over").click();
  await expect(position(page)).toHaveText("Card 1 of 3");
});

test("definition first, shuffle, and a round kept half way", async ({
  page,
  newUser,
}) => {
  await openFlashcards(page, newUser(), 5);
  await button(page, "Definition first").click();
  await expect(card(page, "Definition", "Definition 1")).toBeVisible();
  await button(page, "Flip").click();
  await expect(card(page, "Term", "Term 1")).toBeVisible();
  await button(page, "Got it").click();

  await expect(position(page)).toHaveText("Card 2 of 5");
  await page.reload();
  await expect(position(page)).toHaveText("Card 2 of 5");
  await expect(card(page, "Definition", "Definition 2")).toBeVisible();

  // Ticking an answer check doesn't lose the place.
  await page.getByLabel("Match case on all terms").check();
  await expect(page.getByLabel("Match case on all terms")).toBeChecked();
  await expect(position(page)).toHaveText("Card 2 of 5");

  // Shuffling starts the round again; every card is still in it.
  await button(page, "Shuffle").click();
  await expect(button(page, "Shuffle")).toHaveAttribute("aria-pressed", "true");
  const seen = new Set<string>();
  for (let n = 1; n <= 5; n++) {
    await expect(position(page)).toHaveText(`Card ${n} of 5`);
    seen.add(
      await deck(page)
        .getByRole("button", { name: /Click to flip/ })
        .innerText(),
    );
    if (n < 5) await button(page, "Next").click();
  }
  expect(seen.size).toBe(5);
});

test("the old flashcards address goes to the set page", async ({
  page,
  newUser,
}) => {
  const setId = await openFlashcards(page, newUser(), 1);
  await page.goto(`/sets/${setId}/study/flashcards`);
  await expect(page).toHaveURL(`/sets/${setId}`);
  await expect(card(page, "Term", "Term 1")).toBeVisible();
});

test("changing sides part way asks, and starts fully over", async ({
  page,
  newUser,
}) => {
  await openFlashcards(page, newUser(), 3);
  const swap = button(page, "Definition first");
  const dialog = page.getByRole("dialog", { name: "Start over?" });

  // On the first card it just swaps, and back.
  await swap.click();
  await expect(card(page, "Definition", "Definition 1")).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await swap.click();
  await expect(card(page, "Term", "Term 1")).toBeVisible();

  // A round of the missed card, even on its first card, asks.
  for (const name of ["Got it", "Missed it", "Got it"]) {
    await button(page, "Flip").click();
    await button(page, name).click();
  }
  await button(page, "Study missed (1)").click();
  await swap.click();
  await expect(dialog).toContainText(
    "Switching to definition will reset your progress. You'll start over with every card.",
  );
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(card(page, "Term", "Term 2")).toBeVisible();
  await expect(position(page)).toHaveText("Card 1 of 1");

  await swap.click();
  await dialog.getByRole("button", { name: "Start over" }).click();
  await expect(position(page)).toHaveText("Card 1 of 3");
  await expect(card(page, "Definition", "Definition 1")).toBeVisible();
});
