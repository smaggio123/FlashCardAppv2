import type { Page } from "@playwright/test";
import { addLibrary, getSetId } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, signUp, type User } from "./helpers";

async function openTest(page: Page, user: User, pairs: number) {
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "Deck", pairs }] },
  ]);
  const setId = await getSetId(user.email, "Deck");
  await page.goto(`/sets/${setId}`);
  await page
    .getByRole("navigation", { name: "Study modes" })
    .getByRole("link", { name: /^Test/ })
    .click();
  await expect(page).toHaveURL(`/sets/${setId}/study/test`);
}

const TYPES = ["True / false", "Multiple choice", "Matching", "Written"];

const field = (page: Page, name: string) =>
  page.getByRole("spinbutton", { name: new RegExp(`^${name}`) });

/** Set the count of each type (the others to 0), then start the test. */
async function startWith(page: Page, counts: Record<string, number>) {
  for (const name of TYPES) {
    await field(page, name).fill(String(counts[name] ?? 0));
  }
  await page.getByRole("button", { name: "Start test" }).click();
}

const next = (page: Page) =>
  page.getByRole("button", { name: /^(Next|Finish test)$/ });
const previous = (page: Page) =>
  page.getByRole("button", { name: "Previous", exact: true });
const header = (page: Page) => page.getByText(/^Question \d+ of \d+$/).first();
const status = (page: Page) => page.getByRole("main").getByRole("status");
const terms = (page: Page) => page.getByRole("group", { name: "Terms" });
const definitions = (page: Page) =>
  page.getByRole("group", { name: "Definitions" });

/** The radios are visually hidden; their labels are what gets clicked. */
const choices = (page: Page) => page.locator("label:has(input[type=radio])");
const choose = (page: Page, label: string) =>
  choices(page)
    .filter({ hasText: new RegExp(`^${label}$`) })
    .click();

/** Make every pair still showing in a matching question. */
async function matchAll(page: Page) {
  // Matched pairs fade out before they hide, so skip the disabled ones.
  const names = await terms(page)
    .locator("button:not(:disabled)")
    .allTextContents();
  for (const name of names) {
    const n = name.replace("Term ", "");
    await terms(page).getByRole("button", { name, exact: true }).click();
    await definitions(page)
      .getByRole("button", { name: `Definition ${n}`, exact: true })
      .click();
  }
}

test("choose a mix, then answer all four kinds of question", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 12);

  // 10 questions over every type.
  await expect(field(page, "True / false")).toHaveValue("3");
  await expect(field(page, "Multiple choice")).toHaveValue("3");
  await expect(field(page, "Matching")).toHaveValue("2");
  await expect(field(page, "Written")).toHaveValue("2");
  await expect(status(page)).toHaveText("10 questions in all");

  await startWith(page, {
    "True / false": 2,
    "Multiple choice": 3,
    Matching: 2,
    Written: 2,
  });

  const seen = { trueFalse: 0, multipleChoice: 0, matching: 0, written: 0 };
  for (let n = 1; n <= 9; n++) {
    await expect(header(page)).toHaveText(`Question ${n} of 9`);
    // Can't go on until the question is answered.
    await expect(next(page)).toBeDisabled();

    if (await page.getByText("Choose its definition").isVisible()) {
      seen.multipleChoice++;
      // Four different options, and the right definition is among them
      // exactly once: the wrong ones come from other pairs in the set.
      await expect(choices(page)).toHaveCount(4);
      const options = await choices(page).allTextContents();
      expect(new Set(options).size).toBe(4);
      const term = await page
        .getByRole("region", { name: "Term" })
        .locator("p")
        .textContent();
      const right = `Definition ${term!.replace("Term ", "")}`;
      expect(options.filter((option) => option === right)).toHaveLength(1);
      await choices(page)
        .nth(n % 4)
        .click();
    } else if (
      await page.getByText("Does this definition match the term?").isVisible()
    ) {
      seen.trueFalse++;
      await expect(choices(page)).toHaveText(["True", "False"]);
      await choices(page)
        .nth(n % 2)
        .click();
    } else if (
      await page.getByText("Match each term with its definition").isVisible()
    ) {
      seen.matching++;
      await expect(terms(page).getByRole("button")).toHaveCount(4);
      await matchAll(page);
      await expect(status(page)).toHaveText("All pairs matched!");
    } else {
      seen.written++;
      await expect(page.getByLabel("Type the term")).toBeFocused();
      await page.keyboard.type("my answer");
    }
    await expect(next(page)).toBeEnabled();
    await next(page).click();
  }
  expect(seen).toEqual({
    trueFalse: 2,
    multipleChoice: 3,
    matching: 2,
    written: 2,
  });

  await expect(
    page.getByRole("heading", { name: "Test finished" }),
  ).toBeVisible();

  // Back to settings, with the same counts.
  await page.getByRole("button", { name: "Back to settings" }).click();
  await expect(field(page, "Multiple choice")).toHaveValue("3");
  await expect(field(page, "Matching")).toHaveValue("2");
});

test("written questions: a blank answer doesn't count, and Enter moves on", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 6);
  await startWith(page, { Written: 2 });
  const box = page.getByLabel("Type the term");

  // The question shows a definition and asks for its term.
  await expect(page.getByRole("region", { name: "Definition" })).toContainText(
    "Definition",
  );
  await expect(box).toBeFocused();
  await expect(next(page)).toBeDisabled();
  await page.keyboard.type("   ");
  await expect(next(page)).toBeDisabled();
  await page.keyboard.press("Enter");
  await expect(header(page)).toHaveText("Question 1 of 2");

  await box.fill("Term 3");
  await expect(next(page)).toBeEnabled();
  await page.keyboard.press("Enter");
  await expect(header(page)).toHaveText("Question 2 of 2");
  await expect(box).toHaveValue("");
  await expect(next(page)).toBeDisabled();

  // Going back keeps what was typed; clearing it un-answers the question.
  await previous(page).click();
  await expect(box).toHaveValue("Term 3");
  await box.fill("");
  await expect(next(page)).toBeDisabled();
  await box.fill("Term 4");
  await next(page).click();
  await box.fill("Term 5");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Test finished" }),
  ).toBeVisible();
});

test("matching questions play like Matching mode and record their mistakes", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 8);
  await startWith(page, { Matching: 2 });

  // Four pairs a question. A wrong pair keeps the definition selected, as
  // in Matching mode.
  await expect(terms(page).getByRole("button")).toHaveCount(4);
  const names = await terms(page).getByRole("button").allTextContents();
  const [first, second] = names.map((name) => name.replace("Term ", ""));
  await terms(page)
    .getByRole("button", { name: `Term ${first}`, exact: true })
    .click();
  await definitions(page)
    .getByRole("button", { name: `Definition ${second}`, exact: true })
    .click();
  await expect(status(page)).toHaveText(
    "Not a match. Try another term for that definition.",
  );
  await expect(
    definitions(page).getByRole("button", {
      name: `Definition ${second}`,
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(next(page)).toBeDisabled();

  await terms(page)
    .getByRole("button", { name: `Term ${second}`, exact: true })
    .click();
  await expect(next(page)).toBeDisabled();
  await matchAll(page);
  await expect(status(page)).toHaveText("All pairs matched!");
  await expect(next(page)).toBeEnabled();
  await next(page).click();

  await expect(header(page)).toHaveText("Question 2 of 2");
  await matchAll(page);
  await next(page).click();
  await expect(
    page.getByRole("heading", { name: "Test finished" }),
  ).toBeVisible();
});

test("a finished matching question shows its result when you go back", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 8);
  await startWith(page, { Matching: 2 });

  // Question 1 with one mistake, question 2 clean.
  const [first, second] = (
    await terms(page).getByRole("button").allTextContents()
  ).map((name) => name.replace("Term ", ""));
  await terms(page)
    .getByRole("button", { name: `Term ${first}`, exact: true })
    .click();
  await definitions(page)
    .getByRole("button", { name: `Definition ${second}`, exact: true })
    .click();
  await terms(page)
    .getByRole("button", { name: `Term ${second}`, exact: true })
    .click();
  await matchAll(page);
  await next(page).click();
  await matchAll(page);

  await previous(page).click();
  await expect(header(page)).toHaveText("Question 1 of 2");
  await expect(
    page.getByText("You matched all 4 pairs with 1 mistake."),
  ).toBeVisible();
  await expect(terms(page)).toHaveCount(0);
  await expect(next(page)).toBeEnabled();
  await next(page).click();
  await expect(header(page)).toHaveText("Question 2 of 2");
  await next(page).click();
  await expect(
    page.getByRole("heading", { name: "Test finished" }),
  ).toBeVisible();
});

test("answers can be changed by going back", async ({ page, newUser }) => {
  await openTest(page, newUser(), 6);
  await startWith(page, { "True / false": 2 });

  await expect(previous(page)).toBeDisabled();
  await choose(page, "True");
  await next(page).click();
  await expect(header(page)).toHaveText("Question 2 of 2");
  await expect(next(page)).toHaveText("Finish test");
  await expect(next(page)).toBeDisabled();

  await previous(page).click();
  await expect(header(page)).toHaveText("Question 1 of 2");
  await expect(page.getByRole("radio", { name: "True" })).toBeChecked();
  await choose(page, "False");
  await expect(page.getByRole("radio", { name: "True" })).not.toBeChecked();
  await next(page).click();

  // Question 2 is still unanswered.
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await choose(page, "True");
  await next(page).click();
  await expect(
    page.getByRole("heading", { name: "Test finished" }),
  ).toBeVisible();
});

test("bad counts are flagged and can't be started", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 6);
  const start = page.getByRole("button", { name: "Start test" });

  await field(page, "True / false").fill("-1");
  await expect(status(page)).toHaveText("Use whole numbers from 0 to 50.");
  await expect(field(page, "True / false")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(start).toBeDisabled();
  await field(page, "True / false").fill("51");
  await expect(start).toBeDisabled();
  await field(page, "True / false").fill("1.5");
  await expect(start).toBeDisabled();

  for (const name of TYPES) await field(page, name).fill("0");
  await expect(status(page)).toHaveText("Choose at least one question.");
  await expect(start).toBeDisabled();

  // More questions than the 6 cards is fine: cards are used again.
  await field(page, "Multiple choice").fill("50");
  await expect(status(page)).toHaveText("50 questions in all");
  await start.click();
  await expect(header(page)).toHaveText("Question 1 of 50");
});

test("a one-pair set can only be tested with written questions", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 1);
  for (const name of ["True / false", "Multiple choice", "Matching"]) {
    await expect(field(page, name)).toBeDisabled();
  }
  await expect(
    page.getByText("Needs at least two different definitions."),
  ).toHaveCount(3);
  await expect(field(page, "Written")).toHaveValue("1");
  await expect(status(page)).toHaveText("1 question in all");

  await page.getByRole("button", { name: "Start test" }).click();
  await expect(header(page)).toHaveText("Question 1 of 1");
  await expect(page.getByLabel("Type the term")).toBeFocused();
  await page.keyboard.type("Term 1");
  await expect(next(page)).toHaveText("Finish test");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Test finished" }),
  ).toBeVisible();
});

/**
 * Answer the question on screen, rightly or wrongly. The set's cards are
 * "Term N" / "Definition N", so what's right can be read off the screen.
 */
async function answerQuestion(page: Page, right: boolean) {
  const number = (text: string | null) => text!.replace(/^\D+/, "");
  if (await page.getByText("Choose its definition").isVisible()) {
    const term = await page
      .getByRole("region", { name: "Term" })
      .locator("p")
      .textContent();
    const rightLabel = `Definition ${number(term)}`;
    const options = await choices(page).allTextContents();
    const pick = right ? rightLabel : options.find((o) => o !== rightLabel)!;
    await choose(page, pick);
  } else if (
    await page.getByText("Does this definition match the term?").isVisible()
  ) {
    const [term, definition] = await page
      .getByRole("region", { name: "Statement" })
      .locator("p")
      .allTextContents();
    const isTrue = number(term) === number(definition);
    await choose(page, isTrue === right ? "True" : "False");
  } else if (
    await page.getByText("Match each term with its definition").isVisible()
  ) {
    if (!right) {
      const [first, second] = (
        await terms(page).getByRole("button").allTextContents()
      ).map((name) => number(name));
      await terms(page)
        .getByRole("button", { name: `Term ${first}`, exact: true })
        .click();
      await definitions(page)
        .getByRole("button", { name: `Definition ${second}`, exact: true })
        .click();
      // The wrong pair leaves that definition selected; make its pair.
      await terms(page)
        .getByRole("button", { name: `Term ${second}`, exact: true })
        .click();
    }
    await matchAll(page);
  } else {
    const definition = await page
      .getByRole("region", { name: "Definition" })
      .locator("p")
      .textContent();
    await page
      .getByLabel("Type the term")
      .fill(right ? `Term ${number(definition)}` : "no idea");
  }
  await next(page).click();
}

const MIX = {
  "True / false": 2,
  "Multiple choice": 2,
  Matching: 1,
  Written: 2,
};

test("a perfect test scores 100% and every question is marked correct", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 8);
  await startWith(page, MIX);
  for (let n = 0; n < 7; n++) await answerQuestion(page, true);

  await expect(
    page.getByRole("heading", { name: "Test finished" }),
  ).toBeVisible();
  await expect(page.getByText("100%")).toBeVisible();
  await expect(status(page)).toHaveText("You got 7 of 7 questions right.");
  const review = page.getByRole("article");
  await expect(review).toHaveCount(7);
  await expect(page.getByRole("article", { name: /: correct$/ })).toHaveCount(
    7,
  );
  await expect(page.getByText("Correct answer")).toHaveCount(0);
});

test("wrong answers are scored and shown with the right answers", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 8);
  await startWith(page, MIX);
  // Right, wrong, right, wrong, ... across the seven questions: 4 right.
  for (let n = 0; n < 7; n++) await answerQuestion(page, n % 2 === 0);

  await expect(status(page)).toHaveText("You got 4 of 7 questions right.");
  await expect(page.getByText("57%")).toBeVisible();
  const incorrect = page.getByRole("article", { name: /: incorrect$/ });
  await expect(incorrect).toHaveCount(3);
  await expect(page.getByRole("article", { name: /: correct$/ })).toHaveCount(
    4,
  );

  // Each wrong question says what it should have been (matching shows its
  // mistakes and pairs instead).
  for (const article of await incorrect.all()) {
    const text = (await article.textContent()) ?? "";
    expect(text).toMatch(/Correct answer|All pairs matched, with 1 mistake/);
  }
});

test("try again repeats the same questions with a fresh score", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 8);
  await startWith(page, { "True / false": 3 });
  for (let n = 0; n < 3; n++) await answerQuestion(page, false);
  await expect(status(page)).toHaveText("You got 0 of 3 questions right.");
  await expect(page.getByText("0%")).toBeVisible();
  const statements = await page.getByText(/^Term \d+$/).allTextContents();

  await page.getByRole("button", { name: "Try again" }).click();
  await expect(header(page)).toHaveText("Question 1 of 3");
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(next(page)).toBeDisabled();
  for (let n = 0; n < 3; n++) await answerQuestion(page, true);
  await expect(status(page)).toHaveText("You got 3 of 3 questions right.");
  await expect(page.getByText("100%")).toBeVisible();
  // The review lists the same terms in the same order.
  const again = await page.getByText(/^Term \d+$/).allTextContents();
  expect(again).toEqual(statements);

  await page.getByRole("button", { name: "Back to settings" }).click();
  await expect(field(page, "True / false")).toHaveValue("3");
});
