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

const field = (page: Page, name: string) =>
  page.getByRole("spinbutton", { name: new RegExp(`^${name}`) });
const next = (page: Page) =>
  page.getByRole("button", { name: /^(Next|Finish test)$/ });
/** The radios are visually hidden; their labels are what gets clicked. */
const choices = (page: Page) => page.locator("label:has(input[type=radio])");
const choose = (page: Page, label: string) =>
  choices(page)
    .filter({ hasText: new RegExp(`^${label}$`) })
    .click();
const header = (page: Page) => page.getByText(/^Question \d+ of \d+$/).first();

test("choose a mix, then answer true/false and multiple choice questions", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 12);
  const status = page.getByRole("main").getByRole("status");

  // 10 questions over the types that can be answered so far.
  await expect(field(page, "True / false")).toHaveValue("5");
  await expect(field(page, "Multiple choice")).toHaveValue("5");
  for (const name of ["Matching", "Written"]) {
    await expect(field(page, name)).toBeDisabled();
  }
  await expect(page.getByText("Coming in a later step.")).toHaveCount(2);
  await expect(status).toHaveText("10 questions in all");

  await field(page, "True / false").fill("3");
  await field(page, "Multiple choice").fill("4");
  await expect(status).toHaveText("7 questions in all");
  await page.getByRole("button", { name: "Start test" }).click();

  let trueFalse = 0;
  let multipleChoice = 0;
  for (let n = 1; n <= 7; n++) {
    await expect(header(page)).toHaveText(`Question ${n} of 7`);
    // Can't go on until the question is answered.
    await expect(next(page)).toBeDisabled();
    const radios = page.getByRole("radio");

    if (await page.getByText("Choose its definition").isVisible()) {
      multipleChoice++;
      // Four different options, and the right definition is among them
      // exactly once: the wrong ones come from other pairs in the set.
      await expect(radios).toHaveCount(4);
      const options = await page
        .locator("label:has(input[type=radio])")
        .allTextContents();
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
    } else {
      trueFalse++;
      await expect(
        page.getByText("Does this definition match the term?"),
      ).toBeVisible();
      await expect(page.locator("label:has(input[type=radio])")).toHaveText([
        "True",
        "False",
      ]);
      await choices(page)
        .nth(n % 2)
        .click();
    }
    await expect(next(page)).toBeEnabled();
    await next(page).click();
  }
  expect([trueFalse, multipleChoice]).toEqual([3, 4]);

  await expect(
    page.getByText("You answered 7 of 7 questions.", { exact: false }),
  ).toBeVisible();

  // Back to settings, with the same counts.
  await page.getByRole("button", { name: "Back to settings" }).click();
  await expect(field(page, "True / false")).toHaveValue("3");
  await expect(field(page, "Multiple choice")).toHaveValue("4");
});

test("answers can be changed by going back", async ({ page, newUser }) => {
  await openTest(page, newUser(), 6);
  await field(page, "True / false").fill("2");
  await field(page, "Multiple choice").fill("0");
  await page.getByRole("button", { name: "Start test" }).click();

  const previous = page.getByRole("button", { name: "Previous" });
  await expect(previous).toBeDisabled();
  await choose(page, "True");
  await next(page).click();
  await expect(header(page)).toHaveText("Question 2 of 2");
  await expect(next(page)).toHaveText("Finish test");
  await expect(next(page)).toBeDisabled();

  await previous.click();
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
    page.getByText("You answered 2 of 2 questions.", { exact: false }),
  ).toBeVisible();
});

test("bad counts are flagged and can't be started", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 6);
  const status = page.getByRole("main").getByRole("status");
  const start = page.getByRole("button", { name: "Start test" });

  await field(page, "True / false").fill("-1");
  await expect(status).toHaveText("Use whole numbers from 0 to 50.");
  await expect(field(page, "True / false")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(start).toBeDisabled();
  await field(page, "True / false").fill("51");
  await expect(start).toBeDisabled();
  await field(page, "True / false").fill("1.5");
  await expect(start).toBeDisabled();

  await field(page, "True / false").fill("0");
  await field(page, "Multiple choice").fill("0");
  await expect(status).toHaveText("Choose at least one question.");
  await expect(start).toBeDisabled();

  // More questions than the 6 cards is fine: cards are used again.
  await field(page, "Multiple choice").fill("50");
  await expect(status).toHaveText("50 questions in all");
  await start.click();
  await expect(header(page)).toHaveText("Question 1 of 50");
});

test("a one-pair set can't make a test yet", async ({ page, newUser }) => {
  await openTest(page, newUser(), 1);
  for (const name of ["True / false", "Multiple choice"]) {
    await expect(field(page, name)).toBeDisabled();
  }
  await expect(
    page.getByText("Needs at least two different definitions."),
  ).toHaveCount(2);
  await expect(
    page
      .getByRole("main")
      .getByText(
        "This set needs at least two different definitions to make a test.",
      ),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Start test" })).toBeDisabled();
});
