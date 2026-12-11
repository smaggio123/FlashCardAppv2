import type { Page } from "@playwright/test";
import { addLibrary, getSetId } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, signUp, type User } from "./helpers";

// Keyboard use is the same on a phone with a keyboard attached; one run is
// enough.
test.skip(({ isMobile }) => isMobile, "desktop keyboard only");

async function setUp(page: Page, user: User) {
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "French", pairs: 4 }] },
  ]);
  const setId = await getSetId(user.email, "French");
  return (path: string) => page.goto(`/sets/${setId}${path}`);
}

/**
 * Tab through the page. Everything that takes focus must show that it has
 * it (an outline or ring), and the page must have something to tab to. The
 * radios in Test mode are hidden inputs inside styled labels; for those the
 * label is what shows the ring.
 */
async function expectVisibleFocus(page: Page, tabs = 40) {
  const where = page.url();
  // Start from the top of the page, even where a box has taken focus.
  await page.evaluate(() => {
    document.body.tabIndex = -1;
    document.body.focus();
    document.body.removeAttribute("tabindex");
  });
  const seen = new Set<string>();
  for (let n = 0; n < tabs; n++) {
    await page.keyboard.press("Tab");
    const result = await page.evaluate(async () => {
      // Rings fade in; measure once they have.
      await Promise.all(
        document.getAnimations().map((a) => a.finished.catch(() => {})),
      );
      const el = document.activeElement as HTMLElement | null;
      // (Next's dev tools badge comes after the page in the tab order.)
      if (!el || el === document.body || el.tagName === "NEXTJS-PORTAL") {
        return { body: true as const };
      }
      const target = el.matches("input.sr-only")
        ? (el.closest("label") ?? el)
        : el;
      // A ring is a box-shadow with no blur and some spread; ordinary
      // card shadows blur.
      const ringed = (node: Element) =>
        /0px 0px 0px [1-9]d*px/.test(getComputedStyle(node).boxShadow);
      const has = (node: Element) => {
        const style = getComputedStyle(node);
        return (
          ringed(node) ||
          (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0)
        );
      };
      // Some rings are drawn by a neighbour: a set's row (focus-within), or
      // a flashcard's faces inside its button (group-focus-visible).
      const row = el.closest("li");
      const shown =
        has(target) ||
        (row !== null && has(row)) ||
        [...target.querySelectorAll("*")].some(ringed);
      const rect = target.getBoundingClientRect();
      const name =
        el.getAttribute("aria-label") ??
        (el.textContent ?? "").trim().slice(0, 30);
      return {
        body: false as const,
        id: `${el.tagName}:${name}:${Math.round(rect.top)}`,
        shown,
        label: `<${el.tagName.toLowerCase()}> ${name}`,
      };
    });
    if (result.body) break; // Tabbed out of the page: a full lap.
    if (seen.has(result.id)) break;
    seen.add(result.id);
    expect(result.shown, `${result.label} shows when it has focus`).toBe(true);
  }
  expect(seen.size, `something takes focus on ${where}`).toBeGreaterThan(0);
}

test("every page shows where keyboard focus is", async ({ page, newUser }) => {
  test.setTimeout(90_000);
  const open = await setUp(page, newUser());

  await page.goto("/library");
  await expect(page.getByRole("link", { name: "French" })).toBeVisible();
  await expectVisibleFocus(page);

  await open("");
  await expect(page.getByRole("heading", { name: "French" })).toBeVisible();
  await expectVisibleFocus(page);

  await open("/edit");
  await expect(
    page.getByRole("button", { name: "Save changes" }),
  ).toBeVisible();
  await expectVisibleFocus(page, 60);

  for (const mode of ["learn", "copy-area", "written", "matching"]) {
    await open(`/study/${mode}`);
    await expect(page.locator(".animate-pulse")).toHaveCount(0);
    await expectVisibleFocus(page);
  }

  await open("/study/test");
  await expect(page.getByRole("button", { name: "Start test" })).toBeVisible();
  await expectVisibleFocus(page);
  await page.getByRole("button", { name: "Start test" }).click();
  await expect(page.getByText(/^Question 1 of/).first()).toBeVisible();
  await expectVisibleFocus(page);
});

test("Matching and Test can be done without a mouse", async ({
  page,
  newUser,
}) => {
  test.setTimeout(90_000);
  const open = await setUp(page, newUser());

  // Matching: focus a term, Enter to pick it, then its definition and Space.
  await open("/study/matching");
  const terms = page.getByRole("group", { name: "Terms" }).getByRole("button");
  await expect(terms).toHaveCount(4);
  await terms.first().focus();
  const n = (await terms.first().textContent())!.replace("Term ", "");
  await page.keyboard.press("Enter");
  await expect(terms.first()).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("group", { name: "Definitions" })
    .getByRole("button", { name: `Definition ${n}`, exact: true })
    .focus();
  await page.keyboard.press("Space");
  await expect(terms.first()).toBeDisabled();
  // Focus moves to a pair that's still there rather than back to the page.
  await expect(
    page
      .getByRole("group", { name: "Terms" })
      .locator("button:not(:disabled)")
      .first(),
  ).toBeFocused();

  // Test: arrow keys for choices, typing for written, Enter on the buttons.
  await open("/study/test");
  for (const name of [/^True/, /^Matching/]) {
    await page.getByRole("spinbutton", { name }).fill("0");
  }
  await page.getByRole("spinbutton", { name: /^Multiple choice/ }).fill("1");
  await page.getByRole("spinbutton", { name: /^Written/ }).fill("1");
  await page.getByRole("button", { name: "Start test" }).focus();
  await page.keyboard.press("Enter");

  const next = page.getByRole("button", { name: /^(Next|Finish test)$/ });
  const radios = page.getByRole("radio");
  const textbox = page.getByRole("textbox");
  for (let q = 0; q < 2; q++) {
    await expect(
      page.getByRole("button", { name: `Question ${q + 1}, not answered` }),
    ).toBeVisible();
    if (await radios.first().isVisible()) {
      await radios.first().focus();
      await page.keyboard.press("ArrowDown"); // chooses the next option
      await expect(radios.nth(1)).toBeChecked();
    } else {
      await expect(textbox).toBeFocused();
      await page.keyboard.type("answer");
    }
    await expect(
      page.getByRole("button", { name: `Question ${q + 1}, answered` }),
    ).toBeVisible();
    await next.focus();
    await page.keyboard.press("Enter");
  }
  await expect(
    page.getByRole("heading", { name: "Test finished" }),
  ).toBeVisible();
  // Focus lands on the first button of the results.
  await expect(page.getByRole("button", { name: "Try again" })).toBeFocused();
});

test("Written and Copy Area start with the answer box focused", async ({
  page,
  newUser,
}) => {
  const open = await setUp(page, newUser());

  await open("/study/written");
  await expect(page.getByLabel(/^Type the/)).toBeFocused();
  await page.keyboard.type("wrong");
  await page.keyboard.press("Enter"); // Check
  await expect(page.getByRole("status").first()).toBeVisible();

  await open("/study/copy-area");
  await expect(page.getByRole("textbox")).toBeFocused();
  await page.keyboard.type("x");
  await expect(page.getByRole("button", { name: "Submit" })).toBeEnabled();
});
