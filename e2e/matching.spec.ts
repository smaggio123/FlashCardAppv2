import type { Page } from "@playwright/test";
import { addLibrary, getSetId } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, signUp, type User } from "./helpers";

const terms = (page: Page) => page.getByRole("group", { name: "Terms" });
const definitions = (page: Page) =>
  page.getByRole("group", { name: "Definitions" });
const termButton = (page: Page, n: string) =>
  terms(page).getByRole("button", { name: `Term ${n}`, exact: true });
const definitionButton = (page: Page, n: string) =>
  definitions(page).getByRole("button", {
    name: `Definition ${n}`,
    exact: true,
  });

/** The numbers of the terms showing in this round, e.g. ["3", "7"]. */
async function termNumbers(page: Page) {
  const names = await terms(page).getByRole("button").allTextContents();
  return names.map((name) => name.replace("Term ", ""));
}

/** Match every pair still showing. */
async function matchAll(page: Page) {
  for (const n of await termNumbers(page)) {
    await termButton(page, n).click();
    await definitionButton(page, n).click();
    await expect(termButton(page, n)).toBeHidden();
    await expect(definitionButton(page, n)).toBeHidden();
  }
}

async function openMatching(page: Page, user: User, pairs: number) {
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "Deck", pairs }] },
  ]);
  const setId = await getSetId(user.email, "Deck");
  await page.goto(`/sets/${setId}`);
  await page
    .getByRole("navigation", { name: "Study modes" })
    .getByRole("link", { name: "Matching" })
    .click();
  await expect(page).toHaveURL(`/sets/${setId}/study/matching`);
}

test("match pairs over two rounds, with a wrong pair on the way", async ({
  page,
  newUser,
}) => {
  await openMatching(page, newUser(), 8);

  // 8 pairs make two rounds of 4.
  await expect(page.getByText("Round 1 of 2")).toBeVisible();
  await expect(terms(page).getByRole("button")).toHaveCount(4);
  await expect(definitions(page).getByRole("button")).toHaveCount(4);
  const status = page.getByRole("main").getByRole("status");

  // A wrong pair: the term is deselected, the definition stays selected.
  const [first, second] = await termNumbers(page);
  await termButton(page, first).click();
  await expect(termButton(page, first)).toHaveAttribute("aria-pressed", "true");
  await definitionButton(page, second).click();
  await expect(status).toHaveText(
    "Not a match. Try another term for that definition.",
  );
  await expect(termButton(page, first)).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(definitionButton(page, second)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByText("0 of 4 matched · 1 mistake")).toBeVisible();

  // The right term for that still-selected definition makes a pair, which
  // fades out.
  await termButton(page, second).click();
  await expect(termButton(page, second)).toBeHidden();
  await expect(definitionButton(page, second)).toBeHidden();
  await expect(page.getByText("1 of 4 matched · 1 mistake")).toBeVisible();

  // Clearing the round moves on to the next by itself.
  await matchAll(page);
  await expect(status).toHaveText("Round complete! Next round coming up.");
  await expect(page.getByText("Round 2 of 2")).toBeVisible();
  await expect(terms(page).getByRole("button")).toHaveCount(4);
  // The second round has the other four pairs.
  const seen = new Set([...(await termNumbers(page))]);
  expect(seen.has(first) || seen.has(second)).toBe(false);

  await matchAll(page);
  await expect(
    page.getByText("You matched all 8 pairs with 1 mistake."),
  ).toBeVisible();

  await page.getByRole("button", { name: "Play again" }).click();
  await expect(page.getByText("Round 1 of 2")).toBeVisible();
  await expect(page.getByText("0 of 4 matched")).toBeVisible();
});

test("settings change the pairs used in the next round", async ({
  page,
  newUser,
}) => {
  await openMatching(page, newUser(), 8);
  const settings = page.getByRole("region", { name: "Matching settings" });
  const status = page.getByRole("main").getByRole("status");

  // 8 pairs: two rounds of 4.
  await expect(page.getByText("Round 1 of 2")).toBeVisible();
  const inRound = await termNumbers(page);
  expect(inRound).toHaveLength(4);
  const later = ["1", "2", "3", "4", "5", "6", "7", "8"].filter(
    (n) => !inRound.includes(n),
  );

  // Open settings mid-round: 2 pairs per round, and leave one of the
  // pairs that haven't come up out.
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await settings.getByLabel("Max pairs used per round").selectOption("2");
  const left = later[0];
  await settings
    .getByRole("checkbox", { name: new RegExp(`^Term ${left} `) })
    .uncheck();
  await expect(settings.getByText("(7 of 8)")).toBeVisible();

  // The round under way is untouched, but the plan has changed: the other
  // 3 pairs now make rounds of 2 and 1.
  await expect(page.getByText("Round 1 of 3")).toBeVisible();
  await expect(settings).toContainText("The next round will have 2 pairs.");
  await expect(terms(page).getByRole("button")).toHaveCount(4);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(settings).toBeHidden();

  await matchAll(page);
  await expect(status).toHaveText("Round complete! Next round coming up.");
  await expect(page.getByText("Round 2 of 3")).toBeVisible();
  await expect(terms(page).getByRole("button")).toHaveCount(2);
  expect(await termNumbers(page)).not.toContain(left);

  await matchAll(page);
  await expect(page.getByText("Round 3 of 3")).toBeVisible();
  await expect(terms(page).getByRole("button")).toHaveCount(1);
  expect(await termNumbers(page)).not.toContain(left);

  await matchAll(page);
  await expect(
    page.getByText("You matched all 7 pairs with no mistakes."),
  ).toBeVisible();

  // The size is remembered across visits; the included pairs are not, so a
  // new game has all 8 again (4 rounds of 2).
  await page.reload();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(settings.getByLabel("Max pairs used per round")).toHaveValue(
    "2",
  );
  await expect(page.getByText("Round 1 of 4")).toBeVisible();
  await expect(terms(page).getByRole("button")).toHaveCount(2);
});

test("one pair always stays included, and Select all brings the rest back", async ({
  page,
  newUser,
}) => {
  await openMatching(page, newUser(), 3);
  const settings = page.getByRole("region", { name: "Matching settings" });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const boxes = settings.getByRole("checkbox");

  await boxes.nth(0).uncheck();
  await boxes.nth(1).uncheck();
  await expect(settings.getByText("(1 of 3)")).toBeVisible();
  await expect(boxes.nth(2)).toBeDisabled();
  await expect(
    settings.getByRole("button", { name: "Select all" }),
  ).toBeEnabled();

  // Nothing is left to pick after the current round, so the game ends
  // after it.
  await expect(settings).toContainText(
    "No pairs are left after this round, so the game will end.",
  );

  await settings.getByRole("button", { name: "Select all" }).click();
  await expect(settings.getByText("(3 of 3)")).toBeVisible();
  await expect(
    settings.getByRole("button", { name: "Select all" }),
  ).toBeDisabled();
});

test("Restart in settings starts a new game with the settings right away", async ({
  page,
  newUser,
}) => {
  await openMatching(page, newUser(), 4);
  const settings = page.getByRole("region", { name: "Matching settings" });

  // Play a bit, including a mistake.
  await expect(page.getByText("0 of 4 matched")).toBeVisible();
  const [first, second] = await termNumbers(page);
  await termButton(page, first).click();
  await definitionButton(page, second).click();
  await expect(page.getByText("0 of 4 matched · 1 mistake")).toBeVisible();
  await termButton(page, second).click();
  await expect(page.getByText("1 of 4 matched · 1 mistake")).toBeVisible();

  // Unchecking a pair changes nothing until the game restarts.
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const gone = (await termNumbers(page))[0];
  await settings
    .getByRole("checkbox", { name: new RegExp(`^Term ${gone} `) })
    .uncheck();
  await expect(page.getByText("1 of 4 matched · 1 mistake")).toBeVisible();

  // Restart: fresh progress and mistakes, without the unchecked pair, and
  // the panel stays open.
  await settings
    .getByRole("button", { name: "Restart game with these settings" })
    .click();
  await expect(page.getByText("Round 1 of 1")).toBeVisible();
  await expect(page.getByText("0 of 3 matched")).toBeVisible();
  await expect(page.getByText("mistake")).toHaveCount(0);
  await expect(terms(page).getByRole("button")).toHaveCount(3);
  await expect(termButton(page, gone)).toHaveCount(0);
  await expect(settings).toBeVisible();
  await expect(settings.getByText("(3 of 4)")).toBeVisible();

  // It plays through as normal.
  await matchAll(page);
  await expect(
    page.getByText("You matched all 3 pairs with no mistakes."),
  ).toBeVisible();
});
