import type { Page } from "@playwright/test";
import { addLibrary, getSetId } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, logIn, signUp, type User } from "./helpers";

// DEFAULT_SECONDS in src/lib/study/copy-area.ts, after its one-second pause.
const HIDE_MS = 6000;

const timerButton = (page: Page) =>
  page.getByRole("button", { name: /^Countdown:/ });

/** Resolves once the server has saved this countdown length. */
const saved = (page: Page, seconds: number) =>
  page.waitForResponse(
    (response) => response.request().postData() === `[${seconds}]`,
  );

async function openCopyArea(page: Page, user: User) {
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "Deck", pairs: 2 }] },
  ]);
  const setId = await getSetId(user.email, "Deck");
  await page.goto(`/sets/${setId}`);
  await page
    .getByRole("navigation", { name: "Study modes" })
    .getByRole("link", { name: "Copy Area" })
    .click();
  await expect(page).toHaveURL(`/sets/${setId}/study/copy-area`);
}

test("one full cycle: the definition hides while typing, counts down, shows again, and turns green when right", async ({
  page,
  newUser,
}) => {
  // A fake clock, so the countdown can be stepped through instead of
  // waited on.
  await page.clock.install();
  await openCopyArea(page, newUser());

  const main = page.getByRole("main");
  const term = page.getByRole("region", { name: "Term" });
  const definitionBox = page.getByRole("region", { name: "Definition" });
  const definition = definitionBox.getByText("Definition 1", { exact: true });
  const hiddenNote = definitionBox.getByText("Hidden while you type");
  const timer = timerButton(page);
  const box = page.getByLabel("Type the definition");
  const show = page.getByRole("button", { name: "Show", exact: true });
  const submit = page.getByRole("button", { name: "Submit", exact: true });

  // The term and definition are in separate boxes; the definition shows
  // until typing starts.
  await expect(term).toContainText("Term 1");
  await expect(term).not.toContainText("Definition 1");
  await expect(definition).toBeVisible();
  await expect(timer).toHaveText("5");
  await expect(show).toBeDisabled();
  await expect(box).toBeFocused();

  // Typing hides it and starts the countdown.
  await page.keyboard.type("Def");
  await expect(definition).toBeHidden();
  await expect(hiddenNote).toBeVisible();
  await expect(show).toBeEnabled();
  // The count holds for a second after the last keystroke.
  await page.clock.runFor(900);
  await expect(timer).toHaveText("5");
  await page.clock.runFor(2200);
  await expect(timer).toHaveText("3");

  // Each keystroke restarts it: still hidden after the first deadline.
  await page.keyboard.type("i");
  await expect(timer).toHaveText("5");
  await page.clock.runFor(HIDE_MS - 1000);
  await expect(definition).toBeHidden();
  await expect(timer).toHaveText("1");

  // A pause with no typing shows it again.
  await page.clock.runFor(1500);
  await expect(definition).toBeVisible();
  await expect(hiddenNote).toHaveCount(0);
  await expect(timer).toHaveText("5");

  // Show brings it back without waiting.
  await page.keyboard.type("n");
  await expect(definition).toBeHidden();
  await show.click();
  await expect(definition).toBeVisible();
  await expect(box).toBeFocused();

  // Submitting before it matches is refused.
  await page.keyboard.press("Enter");
  await expect(
    main.getByText("That doesn't match the definition yet."),
  ).toBeVisible();
  await expect(
    page.getByText("Card 1 of 2").filter({ visible: true }),
  ).toBeVisible();

  // A match (case doesn't matter) turns the border green and keeps the
  // definition showing.
  await page.keyboard.type("ITION 1");
  await expect(box).toHaveClass(/border-green-600/);
  await page.clock.runFor(HIDE_MS * 2);
  await expect(definition).toBeVisible();

  // Submit moves on to a fresh card.
  await submit.click();
  await expect(
    page.getByText("Card 2 of 2").filter({ visible: true }),
  ).toBeVisible();
  await expect(term).toContainText("Term 2");
  await expect(box).toHaveValue("");
  await expect(box).not.toHaveClass(/border-green-600/);
  await expect(box).toBeFocused();

  await page.keyboard.type("Definition 2");
  await page.keyboard.press("Enter");
  await expect(page.getByText("You copied all 2 definitions.")).toBeVisible();
});

test("clicking the countdown changes its length, and it's remembered", async ({
  page,
  newUser,
}) => {
  await openCopyArea(page, newUser());
  const timer = timerButton(page);
  const lengthBox = page.getByLabel("Countdown length in seconds");
  const box = page.getByLabel("Type the definition");

  await expect(timer).toHaveText("5");
  await expect(timer).toHaveAttribute("title", /Change how long/);

  // Escape cancels.
  await timer.click();
  await expect(lengthBox).toBeFocused();
  await expect(lengthBox).toHaveValue("5");
  await page.keyboard.type("9");
  await page.keyboard.press("Escape");
  await expect(timer).toHaveText("5");
  await expect(box).toBeFocused();

  // Enter saves (the old value is selected, so typing replaces it), and
  // focus goes back to the answer box.
  await timer.click();
  await page.keyboard.type("12");
  await page.keyboard.press("Enter");
  await expect(timer).toHaveText("12");
  await expect(box).toBeFocused();
  await page.keyboard.type("D");
  await expect(timer).toHaveText(/^1[12]$/);

  // Out-of-range values are clamped, and clicking away saves too. Changing
  // it mid-countdown stops the countdown, so the new length shows.
  const savedLast = saved(page, 60);
  await timer.click();
  await page.keyboard.type("500");
  await page.getByRole("region", { name: "Term" }).click();
  await expect(timer).toHaveText("60");

  // The length survives a reload.
  await savedLast;
  await page.reload();
  await expect(timer).toHaveText("60");
});

test("the countdown length is saved to the account", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await openCopyArea(page, user);
  const url = page.url();
  const timer = timerButton(page);
  await expect(page.getByLabel("Type the definition")).toBeFocused();
  const done = saved(page, 17);
  await timer.click();
  await page.keyboard.type("17");
  await page.keyboard.press("Enter");
  await done;

  // A fresh browser session: nothing but the account to remember it.
  await page.context().clearCookies();
  await page.evaluate(() => localStorage.clear());
  await page.goto("/login");
  await logIn(page, user.email, user.password);
  await expectSignedInAs(page, user.name);
  await page.goto(url);
  await expect(timer).toHaveText("17");
});

test("typing the term instead, with a warning once there's progress", async ({
  page,
  newUser,
}) => {
  await openCopyArea(page, newUser());
  const side = (name: string) =>
    page
      .getByRole("group", { name: "Answer with" })
      .getByText(name, { exact: true });
  const dialog = page.getByRole("dialog", { name: "Start over?" });
  await expect(page.getByLabel("Type the definition")).toBeFocused();

  await side("Term").click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Definition" })).toContainText(
    "Definition 1",
  );
  await expect(page.getByLabel("Type the term")).toBeFocused();
  await page.keyboard.type("Term 1");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Type the term")).toHaveValue("");

  await side("Definition").click();
  await dialog.getByRole("button", { name: "Start over" }).click();
  await expect(
    page.getByText("Card 1 of 2").filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Type the definition")).toBeFocused();
});
