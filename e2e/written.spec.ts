import type { Page } from "@playwright/test";
import { addLibrary, getSetId } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, signUp, type User } from "./helpers";

const copyBox = (page: Page) => page.getByLabel("Type the answer to continue");
const prompt = (page: Page, side: "Term" | "Definition") =>
  page.getByRole("region", { name: side });
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const status = (page: Page) => page.getByRole("main").getByRole("status");

/** Opens Written on a new set, switched to typing the term. */
async function openWritten(
  page: Page,
  user: User,
  pairs: number,
  term?: string,
) {
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    {
      name: "Languages",
      sets: [
        {
          title: "Deck",
          pairs,
          pairText: (n) => ({
            term: term ?? `Term ${n}`,
            definition: `Definition ${n}`,
          }),
        },
      ],
    },
  ]);
  const setId = await getSetId(user.email, "Deck");
  await page.goto(`/sets/${setId}`);
  await page
    .getByRole("navigation", { name: "Study modes" })
    .getByRole("link", { name: "Written" })
    .click();
  await expect(page).toHaveURL(`/sets/${setId}/study/written`);
  // The box takes focus once the page is interactive.
  await expect(page.getByLabel("Type the definition")).toBeFocused();
  await page
    .getByRole("group", { name: "Answer with" })
    .getByText("Term", { exact: true })
    .click();
  await expect(prompt(page, "Definition")).toContainText("Definition 1");
}

test("a wrong answer must be copied out before moving on", async ({
  page,
  newUser,
}) => {
  await openWritten(page, newUser(), 2);
  const answerBox = page.getByLabel("Type the term");

  await expect(answerBox).toBeFocused();
  await page.keyboard.type("Term 9");
  await page.keyboard.press("Enter");
  await expect(status(page)).toHaveText("Not quite. The answer is: Term 1");
  await expect(answerBox).toHaveAttribute("readonly");

  // There's no way past the card except a matching copy: no Continue
  // without one, a mismatch is refused, and the card stays put.
  await expect(copyBox(page)).toBeFocused();
  await expect(button(page, "Continue")).toBeDisabled();
  await page.keyboard.type("Term 9");
  await page.keyboard.press("Enter");
  await expect(
    page.getByText("That doesn't match yet. Type “Term 1”."),
  ).toBeVisible();
  await expect(prompt(page, "Definition")).toContainText("Definition 1");
  await expect(
    page.getByText("Card 1 of 2").filter({ visible: true }),
  ).toBeVisible();

  // A match (ignoring case) turns the box green and moves on.
  await copyBox(page).fill("TERM 1");
  await expect(copyBox(page)).toHaveClass(/border-green-600/);
  await page.keyboard.press("Enter");
  await expect(
    page.getByText("Card 2 of 2").filter({ visible: true }),
  ).toBeVisible();
  await expect(prompt(page, "Definition")).toContainText("Definition 2");
  await expect(answerBox).toBeFocused();
  await expect(answerBox).toHaveValue("");

  await page.keyboard.type("term 2");
  await page.keyboard.press("Enter");
  await expect(status(page)).toHaveText("Correct!");
  await expect(button(page, "See results")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("You got 1 of 2 right.")).toBeVisible();
  await expect(
    page.getByRole("list", { name: "Missed terms" }).getByRole("listitem"),
  ).toHaveText([/Term 1\s*Definition 1/]);
});

test("Hint shows more of the answer each time, never all of it", async ({
  page,
  newUser,
}) => {
  await openWritten(page, newUser(), 1, "bonjour");
  const hint = button(page, "Hint");

  await hint.click();
  await expect(page.getByText("Hint: bo_____")).toBeVisible();
  await expect(page.getByLabel("Type the term")).toBeFocused();
  await hint.click();
  await expect(page.getByText("Hint: bonj___")).toBeVisible();
  await expect(hint).toBeDisabled();

  await page.keyboard.type("bonjour");
  await page.keyboard.press("Enter");
  await expect(status(page)).toHaveText("Correct!");
  await expect(page.getByText(/^Hint:/)).toHaveCount(0);
});

test("answering with the definition shows the term instead", async ({
  page,
  newUser,
}) => {
  await openWritten(page, newUser(), 2);
  await page.getByText("Card 1 of 2").filter({ visible: true }).waitFor();
  // The radios are visually hidden; their labels are the buttons.
  await page
    .getByRole("group", { name: "Answer with" })
    .getByText("Definition")
    .click();
  await expect(page.getByRole("radio", { name: "Definition" })).toBeChecked();

  // Switching sides starts the round again, now asking for definitions.
  await expect(prompt(page, "Term")).toContainText("Term 1");
  await expect(page.getByLabel("Type the definition")).toBeFocused();
  await page.keyboard.type("definition 1");
  await page.keyboard.press("Enter");
  await expect(status(page)).toHaveText("Correct!");
  await page.keyboard.press("Enter");

  await page.keyboard.type("Definition 3");
  await page.keyboard.press("Enter");
  await expect(status(page)).toHaveText(
    "Not quite. The answer is: Definition 2",
  );
  await copyBox(page).fill("Definition 2");
  await page.keyboard.press("Enter");
  await expect(page.getByText("You got 1 of 2 right.")).toBeVisible();
});

test("switching sides part way through asks first", async ({
  page,
  newUser,
}) => {
  await openWritten(page, newUser(), 2);
  await expect(page.getByLabel("Type the term")).toBeFocused();
  await page.keyboard.type("term 1");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Type the term")).toBeFocused();

  const pick = page
    .getByRole("group", { name: "Answer with" })
    .getByText("Definition");
  const dialog = page.getByRole("dialog", { name: "Start over?" });
  await pick.click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByLabel("Type the term")).toBeVisible();

  await pick.click();
  await dialog.getByRole("button", { name: "Start over" }).click();
  await expect(page.getByLabel("Type the definition")).toBeVisible();
  await expect(
    page.getByText("Card 1 of 2").filter({ visible: true }),
  ).toBeVisible();
});
