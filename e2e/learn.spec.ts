import type { Page } from "@playwright/test";
import { addLibrary, getSetId } from "./db";
import { expect, test } from "./fixtures";
import { answerWithTerm, expectSignedInAs, signUp, type User } from "./helpers";

const answerBox = (page: Page) => page.getByLabel("Type the term");
const copyBox = (page: Page) => page.getByLabel("Type the answer to continue");
const definition = (page: Page) =>
  page.getByRole("region", { name: "Definition" });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function openLearn(page: Page, user: User, pairs: number) {
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "Deck", pairs }] },
  ]);
  const setId = await getSetId(user.email, "Deck");
  await page.goto(`/sets/${setId}`);
  await page
    .getByRole("navigation", { name: "Study modes" })
    .getByRole("link", { name: "Learn" })
    .click();
  await expect(page).toHaveURL(`/sets/${setId}/study/learn`);
  await answerWithTerm(page);
  await expect(definition(page)).toContainText("Definition 1");
}

/** Type an answer and press Enter to check it. */
async function answer(page: Page, text: string) {
  await expect(answerBox(page)).toBeFocused();
  await page.keyboard.type(text);
  await page.keyboard.press("Enter");
}

test("a full round by keyboard: right, wrong, shown, then practise the missed", async ({
  page,
  newUser,
}) => {
  await openLearn(page, newUser(), 4);
  const status = page.getByRole("main").getByRole("status");

  // Case and surrounding/extra spaces don't matter.
  await answer(page, "  tERM   1 ");
  await expect(status).toHaveText("Correct!");
  await expect(page.getByText("1 correct")).toBeVisible();
  await expect(button(page, "Continue")).toBeFocused();
  await page.keyboard.press("Enter");

  // A wrong answer shows the right one, which must be typed out (a match,
  // ignoring case) before moving on. Continue alone isn't offered.
  await expect(definition(page)).toContainText("Definition 2");
  await answer(page, "Term two");
  await expect(status).toHaveText("Not quite. The answer is: Term 2");
  await expect(answerBox(page)).toHaveAttribute("readonly");
  await expect(copyBox(page)).toBeFocused();
  await page.keyboard.type("Term too");
  await page.keyboard.press("Enter");
  await expect(
    page.getByText("That doesn't match yet. Type “Term 2”."),
  ).toBeVisible();
  await expect(definition(page)).toContainText("Definition 2");
  await expect(button(page, "Continue")).toHaveCount(1); // the copy box's
  // The box turns green once the copy matches, before pressing Enter.
  await copyBox(page).fill("term ");
  await expect(copyBox(page)).not.toHaveClass(/border-green-600/);
  await copyBox(page).fill("term 2");
  await expect(copyBox(page)).toHaveClass(/border-green-600/);
  await page.keyboard.press("Enter");

  // Show gives up and reveals it; it has to be copied too.
  await expect(definition(page)).toContainText("Definition 3");
  await button(page, "Show").click();
  await expect(status).toHaveText("The answer is: Term 3");
  await expect(copyBox(page)).toBeFocused();
  await page.keyboard.type("Term 3");
  await page.keyboard.press("Enter");

  await expect(
    page.getByText("Card 4 of 4").filter({ visible: true }),
  ).toBeVisible();
  await answer(page, "term 4");
  await expect(status).toHaveText("Correct!");
  await expect(button(page, "See results")).toBeFocused();
  await page.keyboard.press("Enter");

  // Results: the score and the missed terms.
  await expect(page.getByText("You got 2 of 4 right.")).toBeVisible();
  await expect(
    page.getByRole("list", { name: "Missed terms" }).getByRole("listitem"),
  ).toHaveText([/Term 2\s*Definition 2/, /Term 3\s*Definition 3/]);

  // Practise just those two; get both right this time.
  await expect(button(page, "Practice missed (2)")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Practice: Card 1 of 2")).toBeVisible();
  await expect(definition(page)).toContainText("Definition 2");
  await answer(page, "Term 2");
  await page.keyboard.press("Enter");
  await expect(definition(page)).toContainText("Definition 3");
  await answer(page, "Term 3");
  await page.keyboard.press("Enter");
  await expect(page.getByText("You got 2 of 2 right.")).toBeVisible();
  await expect(button(page, "Practice missed (0)")).toHaveCount(0);

  // Start over goes back to all four cards.
  await button(page, "Start over").click();
  await expect(
    page.getByText("Card 1 of 4").filter({ visible: true }),
  ).toBeVisible();
  await expect(definition(page)).toContainText("Definition 1");
});

test("Check needs an answer, and Enter on a blank box does nothing", async ({
  page,
  newUser,
}) => {
  await openLearn(page, newUser(), 2);
  await expect(button(page, "Check")).toBeDisabled();
  await answer(page, "   ");
  await expect(button(page, "Check")).toBeDisabled();
  await expect(page.getByRole("main").getByRole("status")).toHaveText("");
  await expect(answerBox(page)).not.toHaveAttribute("readonly");
});

test("I was right counts a typed miss as correct", async ({
  page,
  newUser,
}) => {
  await openLearn(page, newUser(), 2);
  await answer(page, "something else");
  await button(page, "I was right").click();
  await expect(definition(page)).toContainText("Definition 2");
  await expect(page.getByText("1 correct")).toBeVisible();

  // Giving up isn't an answer to have been right about.
  await button(page, "Show").click();
  await expect(copyBox(page)).toBeVisible();
  await expect(button(page, "I was right")).toHaveCount(0);
  await copyBox(page).fill("Term 2");
  await page.keyboard.press("Enter");
  await expect(page.getByText("You got 1 of 2 right.")).toBeVisible();
});

test("switching sides asks once there's progress", async ({
  page,
  newUser,
}) => {
  await openLearn(page, newUser(), 3);
  const side = (name: string) =>
    page.getByRole("group", { name: "Answer with" }).getByText(name, {
      exact: true,
    });
  const dialog = page.getByRole("dialog", { name: "Start over?" });

  await answer(page, "Term 1");
  await page.keyboard.press("Enter");
  await side("Definition").click();
  await expect(dialog).toContainText(
    "Switching to definition will reset your progress.",
  );
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("radio", { name: "Term" })).toBeChecked();
  await expect(definition(page)).toContainText("Definition 2");

  await side("Definition").click();
  await dialog.getByRole("button", { name: "Start over" }).click();
  await expect(page.getByRole("region", { name: "Term" })).toContainText(
    "Term 1",
  );
  await expect(page.getByText("0 correct")).toBeVisible();
  await expect(page.getByLabel("Type the definition")).toBeFocused();
});

test("shuffle asks every card once", async ({ page, newUser }) => {
  await openLearn(page, newUser(), 5);
  await button(page, "Shuffle").click();
  await expect(button(page, "Shuffle")).toHaveAttribute("aria-pressed", "true");
  const seen = new Set<string>();
  for (let n = 1; n <= 5; n++) {
    await expect(
      page.getByText(`Card ${n} of 5`).filter({ visible: true }),
    ).toBeVisible();
    seen.add(await definition(page).innerText());
    await button(page, "Show").click();
    const shown = await page.getByRole("main").getByRole("status").innerText();
    await copyBox(page).fill(shown.replace(/^.*: /, "").trim());
    await page.keyboard.press("Enter");
  }
  expect(seen.size).toBe(5);
});
