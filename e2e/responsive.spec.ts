import type { Page } from "@playwright/test";
import { addLibrary } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, signUp } from "./helpers";

// These tests are about the phone layout, so they only run on the phone
// project (320 px wide); the rest of the suite runs on both.
test.skip(({ isMobile }) => !isMobile, "phone layout only");

const toggle = (page: Page) =>
  page.getByRole("button", { name: "Folders", exact: true });
const sidebar = (page: Page) => page.locator("#library-sidebar");

/**
 * Nothing sticks out past the right edge, so the page can't be panned
 * sideways. Measured against the phone's real width: a phone browser
 * widens its layout viewport to fit overflowing content, which would hide
 * the overflow from window.innerWidth.
 */
async function expectNoSidewaysScroll(page: Page) {
  const width = page.viewportSize()!.width;
  const { overflow, culprits } = await page.evaluate((width) => {
    const culprits: string[] = [];
    for (const el of document.querySelectorAll("body *")) {
      const box = el.getBoundingClientRect();
      const fixed = getComputedStyle(el).position === "fixed";
      if (box.right > width + 1 && box.width > 0 && !fixed) {
        culprits.push(
          `<${el.tagName.toLowerCase()} class="${String(el.className).slice(0, 70)}"> ends at ${Math.round(box.right)}`,
        );
      }
    }
    return {
      overflow: document.documentElement.scrollWidth - width,
      culprits: culprits.slice(0, 4),
    };
  }, width);
  const where = culprits.join("\n");
  expect(
    overflow,
    `pixels wider than the screen on ${page.url()}: ${where}`,
  ).toBeLessThanOrEqual(0);
}

test("the folder sidebar is a drawer on a phone", async ({ page, newUser }) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "French", pairs: 3 }] },
    { name: "Science", sets: [{ title: "Elements", pairs: 3 }] },
  ]);
  await page.goto("/library");

  // Closed: the page has the whole screen and the sidebar is out of reach.
  await expect(toggle(page)).toHaveAttribute("aria-expanded", "false");
  await expect(sidebar(page)).toBeHidden();
  await expect(page.getByRole("link", { name: /^Science/ })).toHaveCount(0);
  await expectNoSidewaysScroll(page);

  // Open: it slides in, focus goes to its close button, and the page
  // behind can't be used.
  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute("aria-expanded", "true");
  await expect(sidebar(page)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Close folders" }),
  ).toBeFocused();
  // ("inert": no taps, no tabbing, skipped by screen readers.)
  await expect(
    page.locator("[inert]").getByRole("heading", { name: "All sets" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /^Science/ })).toBeVisible();

  // The close button, Escape and tapping outside all close it, and focus
  // goes back to the button that opened it.
  await page.getByRole("button", { name: "Close folders" }).click();
  await expect(sidebar(page)).toBeHidden();
  await expect(page.locator("[inert]")).toHaveCount(0);
  await expect(toggle(page)).toBeFocused();

  await toggle(page).click();
  await expect(sidebar(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sidebar(page)).toBeHidden();
  await expect(toggle(page)).toBeFocused();

  await toggle(page).click();
  await page.mouse.click(310, 300); // the dimmed strip to the right of the drawer
  await expect(sidebar(page)).toBeHidden();

  // Picking a folder goes there and closes the drawer.
  await toggle(page).click();
  await page.getByRole("link", { name: /^Science/ }).click();
  await expect(page.getByRole("heading", { name: "Science" })).toBeVisible();
  await expect(sidebar(page)).toBeHidden();
  await expect(toggle(page)).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("link", { name: "Elements" })).toBeVisible();
});

test("the drawer goes away when the window gets wide", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);

  await toggle(page).click();
  await expect(sidebar(page)).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 700 });
  // Now it's the ordinary sidebar: there, no button, and the page works.
  await expect(toggle(page)).toBeHidden();
  await expect(sidebar(page)).toBeVisible();
  await expect(page.getByRole("heading", { name: "All sets" })).toBeVisible();
  await page.getByRole("link", { name: "Create set" }).click();
  await expect(page).toHaveURL(/\/sets\/new/);
});

const LONG = "Pneumonoultramicroscopicsilicovolcanoconiosis".repeat(2);

test("every page and study mode fits a phone, even with long text", async ({
  page,
  newUser,
}) => {
  test.setTimeout(90_000); // six modes, each compiled on first visit in dev
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  const ids = await addLibrary(user.email, [
    {
      name: "Long",
      sets: [
        {
          title: `A set with a rather long title ${LONG}`,
          pairs: 6,
          pairText: (n) => ({
            term: n === 1 ? LONG : `Term ${n} with a few more words in it`,
            definition: `${n === 2 ? LONG : "Definition"} ${n}: ${"words ".repeat(20)}`,
          }),
        },
      ],
    },
  ]);
  await page.goto(`/library/folders/${ids.Long}`);
  await expectNoSidewaysScroll(page);

  await page
    .getByRole("link", { name: /A set with a rather long title/ })
    .click();
  await expect(page).toHaveURL(/\/sets\/[^/]+$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectNoSidewaysScroll(page);
  const setUrl = page.url();

  for (const mode of [
    "Flashcards",
    "Learn",
    "Copy Area",
    "Written",
    "Matching",
    "Test",
  ]) {
    await page.goto(setUrl);
    await page
      .getByRole("navigation", { name: "Study modes" })
      .getByRole("link", { name: new RegExp(`^${mode}`) })
      .click();
    await expect(page).toHaveURL(/\/study\//);
    await expect(
      page.getByRole("heading", { level: 1, name: mode }),
    ).toBeVisible();
    // Let the mode load (Matching shuffles after the first render).
    await expect(page.locator(".animate-pulse")).toHaveCount(0);
    await expectNoSidewaysScroll(page);
  }

  // A whole test: each kind of question, then the results and review.
  await page.goto(`${setUrl}/study/test`);
  for (const [name, count] of [
    ["True / false", "2"],
    ["Multiple choice", "2"],
    ["Matching", "0"],
    ["Written", "1"],
  ]) {
    await page
      .getByRole("spinbutton", { name: new RegExp(`^${name}`) })
      .fill(count);
  }
  await page.getByRole("button", { name: "Start test" }).click();
  for (let n = 1; n <= 5; n++) {
    await expect(page.getByText(`Question ${n} of 5`).first()).toBeVisible();
    await expectNoSidewaysScroll(page);
    const choice = page.locator("label:has(input[type=radio])").first();
    if (await choice.isVisible()) await choice.click();
    else await page.getByRole("textbox").fill("an answer");
    await page.getByRole("button", { name: /^(Next|Finish test)$/ }).click();
  }
  await expect(
    page.getByRole("heading", { name: "Test finished" }),
  ).toBeVisible();
  await expectNoSidewaysScroll(page);
});

test("a study mode can be played by touch on a phone", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "Deck", pairs: 4 }] },
  ]);
  await page.goto("/library");
  await page.getByRole("link", { name: "Deck" }).click();
  await page
    .getByRole("navigation", { name: "Study modes" })
    .getByRole("link", { name: /^Matching/ })
    .click();

  // Four pairs on a 320 px screen: both columns, every button a tap target.
  const terms = page.getByRole("group", { name: "Terms" });
  const definitions = page.getByRole("group", { name: "Definitions" });
  await expect(terms.getByRole("button")).toHaveCount(4);
  for (const button of await terms.getByRole("button").all()) {
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  for (const n of ["1", "2", "3", "4"]) {
    await terms.getByRole("button", { name: `Term ${n}`, exact: true }).tap();
    await definitions
      .getByRole("button", { name: `Definition ${n}`, exact: true })
      .tap();
  }
  await expect(
    page.getByRole("heading", { name: "All matched" }),
  ).toBeVisible();
});
