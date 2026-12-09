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
const generated = (page: Page) =>
  page.getByRole("region", { name: "Generated test" });
const questions = (page: Page) => generated(page).locator(":scope > ol > li");

test("pick the mix, and the generated test has those questions", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 12);
  const status = page.getByRole("main").getByRole("status");

  // A set starts with 10 questions split over every type.
  await expect(field(page, "True / false")).toHaveValue("3");
  await expect(field(page, "Multiple choice")).toHaveValue("3");
  await expect(field(page, "Matching")).toHaveValue("2");
  await expect(field(page, "Written")).toHaveValue("2");
  await expect(status).toHaveText("10 questions in all");
  await expect(generated(page)).toHaveCount(0);

  // Choose a different mix: the total follows, and so does the test.
  await field(page, "True / false").fill("2");
  await field(page, "Multiple choice").fill("1");
  await field(page, "Matching").fill("1");
  await field(page, "Written").fill("3");
  await expect(status).toHaveText("7 questions in all");
  await page.getByRole("button", { name: "Generate test" }).click();

  await expect(questions(page)).toHaveCount(7);
  const count = (type: string) =>
    questions(page).filter({ hasText: type }).count();
  expect(await count("True / false")).toBe(2);
  expect(await count("Multiple choice")).toBe(1);
  expect(await count("Matching")).toBe(1);
  expect(await count("Written")).toBe(3);

  // The multiple-choice question has four options.
  await expect(
    questions(page)
      .filter({ hasText: "Multiple choice" })
      .getByRole("listitem"),
  ).toHaveCount(4);

  // Generating again keeps the same mix.
  await expect(
    page.getByRole("button", { name: "Generate again" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Generate again" }).click();
  await expect(questions(page)).toHaveCount(7);

  // A type can be left out entirely.
  await field(page, "True / false").fill("0");
  await field(page, "Multiple choice").fill("0");
  await field(page, "Matching").fill("0");
  await page.getByRole("button", { name: "Generate again" }).click();
  await expect(questions(page)).toHaveCount(3);
  await expect(questions(page).filter({ hasText: "Written" })).toHaveCount(3);
});

test("bad counts are flagged and can't be generated", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 6);
  const status = page.getByRole("main").getByRole("status");
  const generate = page.getByRole("button", { name: "Generate test" });

  await field(page, "Written").fill("-1");
  await expect(status).toHaveText("Use whole numbers from 0 to 50.");
  await expect(field(page, "Written")).toHaveAttribute("aria-invalid", "true");
  await expect(generate).toBeDisabled();

  await field(page, "Written").fill("51");
  await expect(generate).toBeDisabled();
  await field(page, "Written").fill("1.5");
  await expect(generate).toBeDisabled();

  for (const name of [
    "True / false",
    "Multiple choice",
    "Matching",
    "Written",
  ]) {
    await field(page, name).fill("0");
  }
  await expect(status).toHaveText("Choose at least one question.");
  await expect(generate).toBeDisabled();

  await field(page, "Written").fill("50");
  await expect(status).toHaveText("50 questions in all");
  await generate.click();
  // More questions than the 6 cards is fine: cards are used again.
  await expect(questions(page)).toHaveCount(50);
});

test("a one-pair set can only make written questions", async ({
  page,
  newUser,
}) => {
  await openTest(page, newUser(), 1);
  await expect(field(page, "Written")).toHaveValue("1");
  for (const name of ["True / false", "Multiple choice", "Matching"]) {
    await expect(field(page, name)).toBeDisabled();
  }
  await expect(
    page.getByText("Needs at least two different definitions."),
  ).toHaveCount(3);

  await page.getByRole("button", { name: "Generate test" }).click();
  await expect(questions(page)).toHaveCount(1);
  await expect(questions(page).first()).toContainText("Written");
});
