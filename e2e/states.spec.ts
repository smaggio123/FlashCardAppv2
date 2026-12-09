import { randomUUID } from "node:crypto";
import { addLibrary, getSetId } from "./db";
import { expect, test } from "./fixtures";
import {
  expectSignedInAs,
  expectUserInSidebar,
  field,
  signUp,
  text,
} from "./helpers";

test("an unknown address shows a not-found page with a way back", async ({
  page,
  newUser,
  allowConsoleErrors,
}) => {
  // A real 404: the browser logs the failed page load.
  allowConsoleErrors(/status of 404/);
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);

  await page.goto("/no/such/page");
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
  await expect(text(page, "This page could not be found.")).toBeVisible();
  await page.getByRole("link", { name: "Back to your library" }).click();
  await expectSignedInAs(page, user.name);
});

test("a missing set or folder is not found, and the library frame stays", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);

  // A missing folder is inside the library, so the sidebar is still there.
  await page.goto(`/library/folders/${randomUUID()}`);
  await expect(
    page.getByRole("heading", { name: "Page not found" }),
  ).toBeVisible();
  await expectUserInSidebar(page, user.name);

  // Sets have their own pages, with the same message.
  for (const path of ["", "/edit", "/study/matching"]) {
    await page.goto(`/sets/${randomUUID()}${path}`);
    await expect(
      page.getByRole("heading", { name: "Page not found" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Back to your library" }),
    ).toBeVisible();
  }
});

test("a new library says what to do first", async ({ page, newUser }) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);

  await expect(text(page, "No sets yet.")).toBeVisible();
  await expect(
    page.getByText("A set is a list of terms and their definitions."),
  ).toBeVisible();
  await page.getByRole("link", { name: "Create your first set" }).click();
  await expect(page).toHaveURL("/sets/new");
  // No folder to put it in yet, and the page says so.
  await expect(
    page.getByText("Sets live in folders, and you don't have one yet."),
  ).toBeVisible();
});

test("an empty folder offers to add a set to it", async ({ page, newUser }) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  const ids = await addLibrary(user.email, [{ name: "Empty", sets: [] }]);

  await page.goto(`/library/folders/${ids.Empty}`);
  await expect(text(page, "This folder has no sets yet.")).toBeVisible();
  await page.getByRole("link", { name: "Create your first set" }).click();
  await expect(page).toHaveURL(`/sets/new?folder=${ids.Empty}`);
  await expect(field(page, "Folder")).toHaveValue(ids.Empty);
});

test("a set with no terms says so, on its page and in every study mode", async ({
  page,
  newUser,
}) => {
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "Blank", pairs: 0 }] },
  ]);
  const setId = await getSetId(user.email, "Blank");

  await page.goto(`/sets/${setId}`);
  await expect(page.getByText("This set has no terms yet.")).toBeVisible();
  await page.getByRole("link", { name: "Add some" }).click();
  await expect(page).toHaveURL(`/sets/${setId}/edit`);

  for (const mode of [
    "flashcards",
    "learn",
    "copy-area",
    "written",
    "matching",
    "test",
  ]) {
    await page.goto(`/sets/${setId}/study/${mode}`);
    await expect(
      page.getByText("This set has no terms to study yet."),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Add some" })).toBeVisible();
  }
});

test("a failed request shows an error page that can try again", async ({
  page,
  newUser,
  allowConsoleErrors,
}) => {
  // The failing server, as the browser and the error page report it.
  allowConsoleErrors(
    /unexpected response was received from the server/i,
    /status of 500/,
  );
  const user = newUser();
  await signUp(page, user);
  await expectSignedInAs(page, user.name);
  await addLibrary(user.email, [
    { name: "Languages", sets: [{ title: "French", pairs: 2 }] },
  ]);
  await page.goto("/library");

  // The server stops answering saves: every server action request fails.
  await page.route(
    (url) => url.pathname.startsWith("/library"),
    (route) =>
      route.request().headers()["next-action"]
        ? route.fulfill({ status: 500, body: "Internal Server Error" })
        : route.continue(),
  );
  await page.getByRole("button", { name: "Actions for French" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Delete set" }).click();

  await expect(
    page.getByRole("heading", { name: "Something went wrong" }),
  ).toBeVisible();
  // Inside the library, so the sidebar is still there.
  await expectUserInSidebar(page, user.name);

  // Once the server is back, trying again brings the page back.
  await page.unroute(() => true);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "All sets" })).toBeVisible();
  await expect(page.getByRole("link", { name: "French" })).toBeVisible();
});
