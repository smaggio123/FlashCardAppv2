import { addLibrary } from "./db";
import { expect, test } from "./fixtures";
import { answerWithTerm, expectSignedInAs, signUp, text } from "./helpers";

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
  await answerWithTerm(page);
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
  await answerWithTerm(page);
  await answer.fill("ete");
  await page.getByRole("button", { name: "Check" }).click();
  await expect(text(page, "Correct!")).toBeVisible();
});

test("the checks can be ticked on the set's page", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  const ids = await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "Words", pairs: 2 }] },
  ]);
  await page.goto(`/library/folders/${ids.Languages}`);
  await page.getByRole("link", { name: "Words" }).click();
  await expect(page.getByRole("heading", { name: "Words" })).toBeVisible();
  const setUrl = page.url();

  const all = page.getByLabel("Match accents on all terms");
  const row = (number: number, name: string) =>
    page
      .getByRole("group", { name: `Typed answers for term ${number}` })
      .getByLabel(name);
  // Each tick is saved by its own request. (Opening the set sends one too, so
  // look at what was sent.)
  const saved = (field: string) =>
    page.waitForResponse(
      (r) => r.request().postData()?.includes(field) ?? false,
    );

  let done = saved("matchCase");
  await row(2, "Match case").check();
  await done;
  done = saved("matchAccents");
  await all.check();
  await expect(row(1, "Match accents")).toBeChecked();
  await done;

  await page.reload();
  await expect(all).toBeChecked();
  await expect(row(1, "Match case")).not.toBeChecked();
  await expect(row(2, "Match case")).toBeChecked();

  // The editor shows the same.
  await page.goto(`${setUrl}/edit`);
  await expect(page.getByLabel("Match accents on all terms")).toBeChecked();
});
