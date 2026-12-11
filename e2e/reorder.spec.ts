import type { Page } from "@playwright/test";
import { addLibrary } from "./db";
import { expect, test } from "./fixtures";
import { expectSignedInAs, signUp } from "./helpers";

const terms = (page: Page) => page.locator('input[name="term"]');

async function expectTerms(page: Page, expected: string[]) {
  await expect
    .poll(() =>
      terms(page).evaluateAll((inputs) =>
        inputs.map((input) => (input as HTMLInputElement).value),
      ),
    )
    .toEqual(expected);
}

/** Opens the editor of a new set with these terms. */
async function openEditor(
  page: Page,
  newUser: () => { name: string; email: string; password: string },
  names: string[],
) {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    {
      name: "Languages",
      sets: [
        {
          title: "Words",
          pairs: names.length,
          pairText: (n) => ({ term: names[n - 1], definition: "meaning" }),
        },
      ],
    },
  ]);
  await page.reload();
  await page.getByRole("link", { name: "Words" }).click();
  await page.getByRole("link", { name: "Edit" }).click();
  await expectTerms(page, names);
}

/** Presses on a row's handle and moves to a point, without letting go. */
async function dragRow(page: Page, row: number, to: { y: number }) {
  const box = (await page
    .getByTitle(`Drag row ${row}`, { exact: true })
    .boundingBox())!;
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, to.y, { steps: 10 });
}

const bottomOf = async (page: Page, row: number) => {
  const box = (await page
    .getByRole("list", { name: "Terms" })
    .getByRole("listitem")
    .nth(row - 1)
    .boundingBox())!;
  return box.y + box.height - 5;
};

test("a dragged order is saved", async ({ page, newUser }) => {
  // Tall enough to hold all three rows, even stacked on a phone.
  await page.setViewportSize({
    width: page.viewportSize()!.width,
    height: 1400,
  });
  await openEditor(page, newUser, ["one", "two", "three"]);

  await dragRow(page, 1, { y: await bottomOf(page, 3) });
  await expectTerms(page, ["two", "three", "one"]);
  // Escape puts it back.
  await page.keyboard.press("Escape");
  await expectTerms(page, ["one", "two", "three"]);
  await page.mouse.up();

  // The card comes along with the pointer; one card's height down swaps it
  // with the next.
  const card = page
    .getByRole("list", { name: "Terms" })
    .getByRole("listitem")
    .filter({ has: page.locator('input[name="term"]') });
  const before = (await card.first().boundingBox())!;
  const grip = (await page.getByTitle("Drag row 1").boundingBox())!;
  const from = grip.y + grip.height / 2;
  await dragRow(page, 1, { y: from + before.height });
  await expectTerms(page, ["two", "one", "three"]);
  await expect
    .poll(async () => (await card.nth(1).boundingBox())!.y - before.y)
    .toBeCloseTo(before.height, 0);
  await page.mouse.up();
  await expectTerms(page, ["two", "one", "three"]);
  // Letting go ends it: moving on changes nothing.
  await page.mouse.move(5, 5);
  await expectTerms(page, ["two", "one", "three"]);

  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { name: "Words" })).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("list", { name: "Terms" }).getByRole("listitem"),
  ).toHaveText([/two/, /one/, /three/]);
});

test("holding a row near the edge scrolls the list", async ({
  page,
  newUser,
}) => {
  const names = Array.from({ length: 12 }, (_, i) => `word ${i + 1}`);
  await openEditor(page, newUser, names);

  await dragRow(page, 1, { y: page.viewportSize()!.height - 10 });
  await expectTerms(page, [...names.slice(1), names[0]]);
  await page.mouse.up();
});
