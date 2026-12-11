import { expect, test } from "./fixtures";
import { expectSignedInAs, signUp, text } from "./helpers";

test("accents and capitals only count where a term asks for them", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await page.goto("/sets/new");
  await page.getByLabel("Title").fill("Seasons");
  await page.getByLabel("Term 1", { exact: true }).fill("été");
  await page.getByLabel("Definition 1").fill("summer");

  // Both checks start off; "all" turns one on for every row, new ones too.
  const all = page.getByLabel("Match accents on all terms");
  const first = page
    .getByRole("group", { name: "Typed answers for row 1" })
    .getByLabel("Match accents");
  await expect(all).not.toBeChecked();
  await expect(first).not.toBeChecked();
  await all.check();
  await expect(first).toBeChecked();
  await page.getByRole("button", { name: "Add term" }).click();
  await expect(
    page
      .getByRole("group", { name: "Typed answers for row 4" })
      .getByLabel("Match accents"),
  ).toBeChecked();
  await page.getByRole("button", { name: "Create set" }).click();
  await expect(page.getByRole("heading", { name: "Seasons" })).toBeVisible();
  const setUrl = page.url();

  // The ticks were saved.
  await page.goto(`${setUrl}/edit`);
  await expect(all).toBeChecked();
  await expect(page.getByLabel("Match case on all terms")).not.toBeChecked();

  // Learn: the accents are needed, capitals aren't. The keys type them.
  await page.goto(`${setUrl}/study/learn`);
  const answer = page.getByLabel("Type the term");
  await answer.fill("ete");
  await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByText("The answer is: été")).toBeVisible();

  const copy = page.getByLabel("Type the answer to continue");
  const key = page.getByRole("button", { name: "é", exact: true }).last();
  await key.click();
  await expect(copy).toBeFocused();
  await copy.pressSequentially("T");
  await key.click({ modifiers: ["Shift"] });
  await expect(copy).toHaveValue("éTÉ");
  await page.getByRole("button", { name: "See results" }).click();
  await expect(page.getByRole("heading", { name: "Round done" })).toBeVisible();

  // With the check off again, the plain letters will do.
  await page.goto(`${setUrl}/edit`);
  await all.uncheck();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Seasons" })).toBeVisible();
  await page.goto(`${setUrl}/study/learn`);
  await answer.fill("ete");
  await page.getByRole("button", { name: "Check" }).click();
  await expect(text(page, "Correct!")).toBeVisible();
});
