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

const askFor = (page: Page, side: "term" | "definition") =>
  page.getByRole("combobox", { name: `Written asking for the ${side}` });

/**
 * Set the count of each type (the others to 0), then start the test. Any
 * written questions ask for the term.
 */
async function startWith(page: Page, counts: Record<string, number>) {
  for (const name of TYPES) {
    await field(page, name).fill(String(counts[name] ?? 0));
  }
  if (counts.Written) {
    await askFor(page, "term").selectOption(String(counts.Written));
  }
  await page.getByRole("button", { name: "Start test" }).click();
}

const next = (page: Page) =>
  page.getByRole("button", { name: /^(Next|Finish test)$/ });
const previous = (page: Page) =>
  page.getByRole("button", { name: "Previous", exact: true });
const answeredButton = (page: Page, n: number) =>
  page.getByRole("button", { name: `Question ${n}, answered`, exact: true });
const unansweredButton = (page: Page, n: number) =>
  page.getByRole("button", {
    name: `Question ${n}, not answered`,
    exact: true,
  });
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

/** Link every term in a matching question to its own definition. */
async function matchAll(page: Page) {
  const names = await terms(page).getByRole("button").allTextContents();
  for (const name of names) {
    // A linked button's text starts with its link number.
    const n = name.replace(/^.*Term /, "");
    await term(page, n).click();
    await definition(page, n).click();
  }
}

const term = (page: Page, n: string) =>
  terms(page).getByRole("button", { name: new RegExp(`Term ${n}$`) });
const definition = (page: Page, n: string) =>
  definitions(page).getByRole("button", {
    name: new RegExp(`Definition ${n}$`),
  });
/** The numbers of the terms shown, in order. */
const termNumbers = async (page: Page) =>
  (await terms(page).getByRole("button").allTextContents()).map((name) =>
    name.replace(/^.*Term /, ""),
  );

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
      await page.getByText("Link each term to its definition").isVisible()
    ) {
      seen.matching++;
      await expect(terms(page).getByRole("button")).toHaveCount(4);
      await matchAll(page);
      await expect(status(page)).toHaveText("4 of 4 linked");
    } else {
      seen.written++;
      await expect(page.getByLabel("Type the term")).toBeFocused();
      await page.keyboard.type("my answer");
    }
    await expect(answeredButton(page, n)).toBeVisible();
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
  await page.keyboard.type("   ");
  await expect(unansweredButton(page, 1)).toBeVisible();

  await box.fill("Term 3");
  await expect(answeredButton(page, 1)).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(header(page)).toHaveText("Question 2 of 2");
  await expect(box).toHaveValue("");

  // Going back keeps what was typed; clearing it un-answers the question.
  await previous(page).click();
  await expect(box).toHaveValue("Term 3");
  await box.fill("");
  await expect(unansweredButton(page, 1)).toBeVisible();
  await box.fill("Term 4");
  await next(page).click();
  await box.fill("Term 5");
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Test finished" }),
  ).toBeVisible();
});

test("matching links can be changed, and nothing is marked until the end", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 8);
  await startWith(page, { Matching: 2 });
  const [first, second, third] = await termNumbers(page);

  // A wrong link is taken like any other, and everything stays on screen.
  await term(page, first).click();
  await expect(term(page, first)).toHaveAttribute("aria-pressed", "true");
  await definition(page, second).click();
  await expect(status(page)).toHaveText("1 of 4 linked");
  await expect(terms(page).getByRole("button")).toHaveCount(4);
  await expect(definitions(page).getByRole("button")).toHaveCount(4);
  await expect(unansweredButton(page, 1)).toBeVisible();

  // Using that definition again moves it (picked first this time).
  await definition(page, second).click();
  await term(page, second).click();
  await expect(status(page)).toHaveText("1 of 4 linked");
  await expect(term(page, first)).not.toContainText("Link");

  // By keyboard.
  await term(page, third).press("Enter");
  await definition(page, third).press("Space");
  await expect(status(page)).toHaveText("2 of 4 linked");

  await page.getByRole("button", { name: "Clear links" }).click();
  await expect(status(page)).toHaveText("0 of 4 linked");

  // Two swapped, two right; kept while away on another question.
  await term(page, first).click();
  await definition(page, second).click();
  await term(page, second).click();
  await definition(page, first).click();
  const [, , , fourth] = await termNumbers(page);
  for (const n of [third, fourth]) {
    await term(page, n).click();
    await definition(page, n).click();
  }
  await expect(answeredButton(page, 1)).toBeVisible();
  await next(page).click();
  await matchAll(page);
  await previous(page).click();
  await expect(status(page)).toHaveText("4 of 4 linked");
  await next(page).click();
  await next(page).click();
  await expect(status(page)).toHaveText("You got 6 of 8 points.");

  // Copy Area gets only the two wrong pairs.
  await page.getByRole("link", { name: "Focus on incorrect" }).click();
  await expect(page.getByText("Only the 2 cards you missed.")).toBeVisible();
  await expect(
    page.getByText("Card 1 of 2", { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Copy every card" }).click();
  await expect(
    page.getByText("Card 1 of 8", { exact: true }).filter({ visible: true }),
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

  await askFor(page, "term").selectOption("1");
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
    const shown = await page
      .getByRole("region", { name: "Term" })
      .locator("p")
      .textContent();
    const rightLabel = `Definition ${number(shown)}`;
    const options = await choices(page).allTextContents();
    const pick = right ? rightLabel : options.find((o) => o !== rightLabel)!;
    await choose(page, pick);
  } else if (
    await page.getByText("Does this definition match the term?").isVisible()
  ) {
    const [one, other] = await page
      .getByRole("region", { name: "Statement" })
      .locator("p")
      .allTextContents();
    const isTrue = number(one) === number(other);
    await choose(page, isTrue === right ? "True" : "False");
  } else if (
    await page.getByText("Link each term to its definition").isVisible()
  ) {
    await matchAll(page);
    if (!right) {
      // Swap one pair for another: both of those are then wrong.
      const [first, second] = await termNumbers(page);
      await term(page, first).click();
      await definition(page, second).click();
      await term(page, second).click();
      await definition(page, first).click();
    }
  } else {
    const shown = await page
      .getByRole("region", { name: "Definition" })
      .locator("p")
      .textContent();
    await page
      .getByLabel("Type the term")
      .fill(right ? `Term ${number(shown)}` : "no idea");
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
  await expect(status(page)).toHaveText("You got 10 of 10 points.");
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
  // Right, wrong, right, wrong, ... across the seven questions.
  for (let n = 0; n < 7; n++) await answerQuestion(page, n % 2 === 0);

  await expect(status(page)).toHaveText(/^You got \d+ of 10 points\.$/);
  await expect(page.getByText(/^\d+%$/)).toBeVisible();
  // (A matching question with a swap is part marks, so also "incorrect".)
  const incorrect = page.getByRole("article", { name: /: incorrect$/ });
  await expect(incorrect).toHaveCount(3);
  await expect(page.getByRole("article", { name: /: correct$/ })).toHaveCount(
    4,
  );

  // Each wrong question says what it should have been (matching shows its
  // mistakes and pairs instead).
  for (const article of await incorrect.all()) {
    const text = (await article.textContent()) ?? "";
    expect(text).toMatch(/Correct answer|2 of 4 pairs right/);
  }
});

test("try again repeats the same questions with a fresh score", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 8);
  await startWith(page, { "True / false": 3 });
  for (let n = 0; n < 3; n++) await answerQuestion(page, false);
  await expect(status(page)).toHaveText("You got 0 of 3 points.");
  await expect(page.getByText("0%")).toBeVisible();
  const statements = await page.getByText(/^Term \d+$/).allTextContents();

  await page.getByRole("button", { name: "Try again" }).click();
  await expect(header(page)).toHaveText("Question 1 of 3");
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  for (let n = 0; n < 3; n++) await answerQuestion(page, true);
  await expect(status(page)).toHaveText("You got 3 of 3 points.");
  await expect(page.getByText("100%")).toBeVisible();
  // The review lists the same terms in the same order.
  const again = await page.getByText(/^Term \d+$/).allTextContents();
  expect(again).toEqual(statements);

  await page.getByRole("button", { name: "Back to settings" }).click();
  await expect(field(page, "True / false")).toHaveValue("3");
});

test("questions can be jumped to and skipped, with a warning to finish", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 6);
  await startWith(page, { Written: 5 });

  await page.getByRole("button", { name: /^Question 5,/ }).click();
  await expect(header(page)).toHaveText("Question 5 of 5");
  await page.getByLabel("Type the term").fill("a guess");
  await expect(answeredButton(page, 5)).toHaveAttribute("aria-current", "step");

  await next(page).click();
  const dialog = page.getByRole("dialog", { name: "Finish the test?" });
  await expect(dialog).toContainText("4 questions aren't answered.");
  await dialog.getByRole("button", { name: "Keep going" }).click();
  await expect(header(page)).toHaveText("Question 5 of 5");

  await next(page).click();
  await dialog.getByRole("button", { name: "Finish anyway" }).click();
  await expect(status(page)).toHaveText("You got 0 of 5 points.");
  await expect(page.getByText("No answer")).toHaveCount(4);
});

test("leaving ends the test, after asking", async ({ page, newUser }) => {
  await openTest(page, newUser(), 8);
  await startWith(page, { Written: 2 });
  await page.getByLabel("Type the term").fill("half done");
  const back = page.getByRole("main").getByRole("link", { name: "Deck" });

  // Saying no stays put, with the answer.
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toContain("It will end");
    void dialog.dismiss();
  });
  await back.click();
  await expect(page.getByLabel("Type the term")).toHaveValue("half done");

  page.once("dialog", (dialog) => void dialog.accept());
  await back.click();
  await expect(page).toHaveURL(/\/sets\/[^/]+$/);
  await page
    .getByRole("navigation", { name: "Study modes" })
    .getByRole("link", { name: /^Test/ })
    .click();
  await expect(field(page, "Written")).toBeVisible();
  await expect(header(page)).toHaveCount(0);
});

test("cancelling a test goes back to the settings", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 8);
  await startWith(page, { Written: 2 });
  const dialog = page.getByRole("dialog", { name: "Cancel this test?" });
  await page.getByRole("button", { name: "Cancel test" }).click();
  await dialog.getByRole("button", { name: "Cancel test" }).click();
  await expect(field(page, "Written")).toBeVisible();
  await expect(header(page)).toHaveCount(0);
});

test("written questions can ask for either side", async ({ page, newUser }) => {
  await openTest(page, newUser(), 6);
  for (const name of TYPES) {
    await field(page, name).fill(name === "Written" ? "3" : "0");
  }
  await askFor(page, "definition").selectOption("3");
  // The other drop-down has nothing left to claim.
  await expect(askFor(page, "term").locator("option")).toHaveCount(1);
  await page.getByRole("button", { name: "Start test" }).click();
  for (let n = 1; n <= 3; n++) {
    await expect(header(page)).toHaveText(`Question ${n} of 3`);
    await expect(page.getByLabel("Type the definition")).toBeVisible();
    if (n < 3) await next(page).click();
  }
});

test("matching questions can have a chosen number of pairs, a point each", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 8);
  const pairs = page.getByLabel("Pairs in each matching question");
  await expect(pairs).toHaveValue("4");
  await pairs.fill("9");
  for (const name of TYPES) {
    await field(page, name).fill(name === "Matching" ? "1" : "0");
  }
  await expect(status(page)).toHaveText(
    "Use 2 to 8 pairs in a matching question.",
  );
  await pairs.fill("6");
  await page.getByRole("button", { name: "Start test" }).click();
  await expect(terms(page).getByRole("button")).toHaveCount(6);
  await matchAll(page);
  await next(page).click();
  await expect(status(page)).toHaveText("You got 6 of 6 points.");
  await expect(
    page.getByRole("link", { name: "Focus on incorrect" }),
  ).toHaveCount(0);
});

test("running out of time shows the results", async ({ page, newUser }) => {
  await page.clock.install();
  await openTest(page, newUser(), 6);
  await page.getByLabel("Time limit").check();
  await expect(
    page.getByText("The test ends when the time runs out"),
  ).toBeVisible();
  await page.getByLabel("Minutes").fill("2");
  await startWith(page, { Written: 2 });

  await expect(page.getByRole("timer")).toHaveText("2:00");
  await page.getByLabel("Type the term").fill("anything");
  await page.clock.runFor(60_000);
  await expect(page.getByRole("timer")).toHaveText("1:00");
  await page.clock.runFor(61_000);
  await expect(
    page.getByRole("heading", { name: "Test finished" }),
  ).toBeVisible();
  await expect(status(page)).toHaveText("You got 0 of 2 points.");
});
