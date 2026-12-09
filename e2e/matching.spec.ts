import type { Page } from "@playwright/test";
import { addLibrary, getSetId } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, signUp } from "./helpers";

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

test("match pairs over two rounds, with a wrong pair on the way", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "Deck", pairs: 8 }] },
  ]);
  const setId = await getSetId(user.email, "Deck");
  await page.goto(`/sets/${setId}`);
  await page
    .getByRole("navigation", { name: "Study modes" })
    .getByRole("link", { name: "Matching" })
    .click();
  await expect(page).toHaveURL(`/sets/${setId}/study/matching`);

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
