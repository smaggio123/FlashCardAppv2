# Flashcards

A flashcard study app: folders, sets of term/definition pairs, and several
study modes (flashcards, learn, written, copy area, matching, test).

Built with Next.js (App Router) and TypeScript, Tailwind CSS with shadcn/ui,
and PostgreSQL. The roadmap is in [plan.md](plan.md).

## Prerequisites

- [Node.js](https://nodejs.org) 26 (the version this project is built and
  tested with) and npm
- [Docker](https://www.docker.com/products/docker-desktop/) with Docker
  Compose, for the local database
- Git

## Setup

1. Clone the repository and install dependencies:

   ```sh
   git clone <repo-url> flashcard_app
   cd flashcard_app
   npm ci
   ```

2. Create your local environment file from the example:

   ```sh
   cp .env.example .env
   ```

   On Windows PowerShell: `Copy-Item .env.example .env`

   The defaults in `.env.example` already match the local database.

3. Start the database (Docker must be running):

   ```sh
   docker compose up -d
   ```

4. Create the database tables:

   ```sh
   npm run db:migrate
   ```

   `npm ci` already generated the Prisma client (into `src/generated/prisma`,
   which is not committed). After changing `prisma/schema.prisma`, run
   `npm run db:migrate` again to create a migration and regenerate it.

   Optionally load demo data (safe to run again; it resets the demo user's
   folders):

   ```sh
   npm run db:seed
   ```

   This creates `demo@example.com` with password `demo-password`, and two
   folders ("Languages" and "Science") holding three sets. Log in and open
   <http://localhost:3000/library> to see them.

5. Start the dev server and open <http://localhost:3000>:

   ```sh
   npm run dev
   ```

### Running the end-to-end tests

Playwright needs a browser the first time:

```sh
npx playwright install chromium
npm run test:e2e
```

`test:e2e` starts the dev server on port 3000 if one is not already running.
It needs Postgres running (`docker compose up -d`) because the tests sign up
real accounts in the dev database. Those accounts all use `@e2e.test`
emails, and `e2e/cleanup.ts` deletes them (with their sessions and data)
before and after each run. Other accounts are never touched.

Tests import `test` and `expect` from `e2e/fixtures.ts`, not straight from
Playwright. The fixture fails any test whose page logs a console error,
because in dev that's how Next reports render problems such as prerender
errors. The few known-harmless messages are listed in `IGNORED_ERRORS`
there.

Every test runs twice, in two Playwright projects: `chromium` (a desktop
browser) and `mobile` (an iPhone SE: 320 px wide, touch). Run one with
`npx playwright test --project=mobile`. On the phone the library sidebar is
a drawer, so tests that use it go through `openSidebar`, `closeSidebar`
and `expectFolders` in `e2e/helpers.ts`, which do nothing extra on
desktop. `e2e/responsive.spec.ts` runs on the phone only.

## Scripts

| Command                | What it does                        |
| ---------------------- | ----------------------------------- |
| `npm run dev`          | Start the dev server on port 3000   |
| `npm run build`        | Production build                    |
| `npm start`            | Run the production build            |
| `npm run lint`         | ESLint                              |
| `npm run format`       | Format all files with Prettier      |
| `npm run format:check` | Report files that are not formatted |
| `npm test`             | Unit + database tests (Vitest)      |
| `npm run test:watch`   | Same, in watch mode                 |
| `npm run test:e2e`     | Browser tests (Playwright)          |
| `npm run db:migrate`   | Apply/create Prisma migrations      |
| `npm run db:generate`  | Regenerate the Prisma client        |
| `npm run db:seed`      | Load demo user and flashcards       |

## Database

`docker-compose.yml` runs PostgreSQL 17 on `localhost:5432` with a
`flashcards` user, password and database. Data is kept in a Docker volume.

```sh
docker compose up -d     # start
docker compose down      # stop, keep data
docker compose down -v   # stop and delete all data
```

If port 5432 is already in use, set `POSTGRES_PORT` (for example
`POSTGRES_PORT=5433`) before `docker compose up`, and change the port in
`DATABASE_URL` in `.env` to match.

### Test database

`npm test` includes database tests (files named `*.db.test.ts`, covering the
data-access layer and sign-in). They need Postgres running (`docker compose up -d`) and use a separate database,
`flashcards_test`, which is created, migrated and emptied automatically on
each run. Your dev data is never touched. To use a different database, set
`TEST_DATABASE_URL`. To run only one group: `npx vitest run --project unit`
or `--project db`.

## Authentication

Auth.js (`next-auth` v5) with email + password sign-in, configured in
`src/auth.ts` and mounted at `/api/auth/*`. Sessions live in the `sessions`
table: the cookie holds only a random token, and signing out deletes the row.
Passwords are hashed with bcrypt (`src/lib/auth/password.ts`).

`AUTH_SECRET` must be set in `.env`. Generate one with:

```sh
npx auth secret
```

(or any random string of 32+ characters).

Pages: `/signup` creates an account and signs it in, `/login` signs in (and
honours a `?callbackUrl=/some/path` on this site), and the Log out button
ends the session. Both forms are validated with Zod
(`src/lib/auth/schemas.ts`): passwords need at least 8 characters and at most
72 bytes, which is bcrypt's limit. Emails are trimmed and lowercased. A wrong
password and an unknown email get the same "Wrong email or password." message.
To check the raw session, open <http://localhost:3000/api/auth/session>.

Pages that depend on the signed-in user read it inside `<Suspense>` (via
`getCurrentUser()` in `src/lib/auth/session.ts`). The project has Next's
Cache Components turned on, and with it, reading cookies outside a Suspense
boundary breaks prerendering.

Auth.js normally allows only JWT sessions with email + password sign-in.
`src/auth.ts` explains how it's set up to use database sessions instead.

### Route protection

`src/proxy.ts` (Next 16's name for middleware) runs before every request.
Anyone without a session cookie is sent to `/login?callbackUrl=<where they
were going>`. Logged-out calls to API routes get a 401 instead. The public
paths are `/`, `/login`, `/signup` and `/api/auth/*`. They're listed in
`src/lib/auth/route-access.ts`, so add new public routes there.

The proxy only checks that the cookie exists, without querying the database
(Next recommends this because the proxy also runs on prefetches). Pages and
server actions still check the session for real, so a stale or made-up
cookie gets no further than the proxy.

## Names and limits

Folder names are up to 50 characters and unique per user, ignoring case; set
titles are up to 100 characters, and a set holds up to 250 pairs. Duplicate
set titles are allowed. The uniqueness is an index on `lower(name)` that
`schema.prisma` can't describe, so it lives only in the
`unique_folder_names` migration (which first renames any duplicates to
"Name (2)").

New accounts start with a "My sets" folder, which can be renamed but not
deleted. Accounts made before it existed don't have one. The set editor has a
**New folder** button, which keeps what you've typed.

Each folder has a "…" menu (Rename, Delete) in the sidebar and beside the
folder page's heading. Deleting the folder on screen goes to All sets;
deleting another from the sidebar leaves you where you are.

The Delete dialog lists the folder's sets (each name opens the set in a new
tab) and asks, set by set, whether to move it to another folder or delete it.
Moving is preselected. The moves and the delete happen in one transaction, and
a set added to the folder since the dialog was filled stops it rather than
being deleted unseen.

All sets and folder pages share a **Sort** button: **Last viewed** (the
default), **Last edited** (which includes renaming and moving) or **Name**. The arrow on the left of the
button points up for ascending and down for descending, and clicking it
reverses the order (as the menu also can). The
choice is remembered in the browser (`src/lib/library/sort-sets.ts`). Viewing or studying a set counts as opening it; editing, renaming and moving
don't. The visit is saved from the browser (`MarkOpened`) without touching the
set's `updatedAt`.

## Creating and editing sets

`/sets/new` (the **Create set** button in the library top bar) and
`/sets/[setId]/edit` (**Edit** in a set's menu) share one editor
(`src/components/sets/set-editor.tsx`): a title, a folder picker, and
term/definition rows with buttons to add, remove, and move rows up or down.
Rows can also be picked up and dragged by their handle with a mouse or finger (Escape
cancels; the list scrolls near the window edge).
From a folder page, Create set preselects that folder. Rows left completely
blank are skipped; a row with only a term or only a definition is flagged.
Text is trimmed, and line breaks in definitions are stored as `\n` (browsers
send `\r\n`). Validation lives in `src/lib/library/set-form.ts` (unit
tested), and saving goes back to the set's folder.

Saving an edit replaces the set's title, folder and pairs in one transaction
(`updateSet` in `src/lib/db/sets.ts`). Pairs keep their IDs: the editor
sends each row's ID, and the save updates those pairs, creates the new rows
and deletes the removed ones (`savePairs` in `src/lib/db/pairs.ts`).

Next keeps recently visited pages mounted but hidden, with their state. The
editor starts fresh after a successful save, and reloads when the saved set
has changed since.

With unsaved changes, closing or refreshing the page, following a link, or
going Back or Forward asks first (`use-leave-warning.ts`, with `src/instrumentation-client.ts` so that Back is
seen before the router acts on it); leaving discards
the changes. Back and Forward need a browser with the Navigation API.

## Deleting sets

**Delete** in a set's library menu, or **Delete set** on its edit page, asks
for confirmation (saying how many terms go with it) and then deletes the set.
The database cascades the delete to its pairs. From the library the list
updates in place; from the edit page you land in the set's folder.
`e2e/delete-set.spec.ts` checks the set and pair rows are gone from the
database.

## Set overview

Clicking a set in the library (anywhere on its row) opens `/sets/[setId]`:
its title, term count, Edit and Delete buttons, a link to each study mode,
and every term with its definition in order. Creating or saving a set also
lands here. The study modes are listed in `src/lib/study/modes.ts`; each
links to `/sets/[setId]/study/[mode]`. An unknown mode, or another user's
set, shows the not-found page.

## Flashcards mode

A set's page has its flashcards between the study modes and the term list,
one card at a time. Click the card, press **Space** or **Enter**, or use
**Flip** to turn it over; **←** and **→** (or Previous and Next) move between
cards. Once turned, a card can be marked **Got it** or **Missed it**. After
the last one the results offer **Study missed** or **Start over**.
**Shuffle** mixes the cards (starting the round again) and **Definition
first** swaps the sides: freely on the first card of a fresh round, and
otherwise after a warning, since it starts over with every card. The round is kept in the browser tab, not in the
account, and starts over if the cards are edited. The rules are a pure
reducer in `src/lib/study/flashcards.ts` with unit tests;
`e2e/flashcards.spec.ts` drives it. The keys only act while the cards are on
screen and nothing else on the page has focus. `/study/flashcards`, where
they used to be, redirects to the set page.

## Learn mode

`/sets/[setId]/study/learn` shows one side of each card in turn; type the
other and press **Enter** (or **Check**). **Answer with** picks the side you
type, the definition by default; switching part way asks first, since it
starts over. **Shuffle** mixes the cards and starts the round again. **Show**
gives up and reveals the answer. After a correct answer, **Enter**
continues. After a wrong answer or Show, you must type the answer out (the
box turns green once it matches), and only a matching copy moves on; after a
wrong answer, **I was right** counts it as correct instead.

Answers are compared by `isCorrectAnswer` in
`src/lib/study/answers.ts` (unit-tested), which later modes will share: surrounding
or repeated spaces are ignored and punctuation and spelling count.
Capitals and accents count only for pairs that ask for them (**Match
case** and **Match accents** in the set editor or on the set's page, off by default, with a
switch for all terms). Accents are only ignored on Latin and Greek letters.
Under each answer box, keys type the special letters used anywhere in the
set (Shift-click for a capital). After the last card you get your score and the missed
terms, then **Practice missed** (a round of just those) or **Start over**.
The round flow is a pure reducer in `src/lib/study/learn.ts`.

## Written mode

`/sets/[setId]/study/written` works like Learn, with two differences.
**Answer with** picks whether you type the definition (shown the term, the
default) or the term; switching starts a new round. Instead of
Show there's **Hint**, which shows more of the answer each time, with the
rest as underscores (`bo_____`): two letters of a single word, or about a
quarter (one to three words) of a longer answer. Hints stop at about 60%;
spaces and punctuation always show. A wrong answer has to be copied out
before moving on, exactly as in Learn. The round state is Learn's reducer
plus a hint count, in `src/lib/study/written.ts` (unit-tested). Learn and
Written share their progress line, feedback box and results screen
(`src/components/study/answer-parts.tsx`).

## Copy Area mode

`/sets/[setId]/study/copy-area` shows one side of a card in a box and the
other below it, and you type that one out: the definition by default, or the
term with **Answer with** (switching part way asks first). The answer hides
as soon as you type. After a second without typing a countdown in the corner
starts, from 5 seconds; each keystroke restarts both. When it reaches zero,
the answer shows again so you can look; **Show** brings it back straight
away. Once the box matches (case and extra spaces aside), its border turns
green and the answer stays shown; **Submit** (or **Enter**) moves on, and a
submit that doesn't match yet is refused. The countdown is a pure reducer
that takes the time as input, in `src/lib/study/copy-area.ts` (unit-tested
for the pause, reset, expiry, Show and correct answers); the Playwright test
steps through it with a fake clock.

Click the countdown (it shows a pencil, and its border darkens on hover)
to change its length, from 1 to 60 seconds: **Enter** or clicking away
saves, **Escape** cancels. A change stops a countdown that's running and
applies from the next keystroke. The length is saved to your account and in
this browser, which visitors (and accounts with none saved) use.

## Matching mode

`/sets/[setId]/study/matching` deals the set into rounds of up to 6 pairs,
split as evenly as possible (8 pairs make 4 + 4), with the terms and
definitions shuffled in two columns. Click a term, then a definition (or
the other way round). A correct pair turns green and fades out. A wrong
pair flashes red, deselects the term and keeps the definition selected, so
you can try another term against it. Clearing a round moves on to the next
by itself; at the end you see your mistake count and can play again with a
new shuffle. Cards with exactly the same term and definition count as each
other's match.

**Settings** (the button above the board) choose how many pairs go in a
round (2 to 12) and which pairs are included (at least one stays). They
apply from the next round: each round is picked, when it starts, from the
included pairs not yet matched, and the panel says how big the next round
will be. **Restart game with these settings** (in the same panel) starts a
new game straight away instead, with fresh progress and a new shuffle. The
**Max pairs used per round** choice is remembered in this browser
(`localStorage`); the included pairs are not.

The game is a pure reducer in `src/lib/study/matching.ts` (unit-tested);
shuffling takes its random source as input, and happens after the page
loads so the server and browser don't disagree.

## Test mode

`/sets/[setId]/study/test` starts with settings: how many questions of each
type (0 to 50 each), the pairs in each matching question (2 to 12, by
default 4), how many written questions must ask for the term or the
definition (any others are random), and an optional **Time limit** in
minutes. A set starts with up to 10 questions split over all four types
(true/false, multiple choice, matching, written). Types that need at least two
different definitions are off for tiny sets, so a one-pair set can only be
given written questions.

Numbered buttons show which questions are answered and jump to any of them;
**Previous** and **Next** step through. Questions can be skipped: **Finish
test** warns first if any aren't answered. True/false shows a term with a
definition and asks whether they match. Multiple choice shows a term with
four definitions to choose from. Written shows one side of a card and a box
to type the other in (a blank box doesn't count as answered). Matching shows
terms and definitions to link (`linking-board.tsx`): everything stays on
screen, linked items share a number, links can be changed, and nothing is
marked until the end.

**Cancel test** (which asks first) goes back to the settings. Leaving the page
also ends the test, after the browser or the app asks; nothing is saved. With
a time limit the test ends at zero.

**Results.** The score is in points: one for each true/false, multiple choice
and written question, and for matching a point per right link. A review lists every question with
what you answered and the right answer for the ones you missed. **Try
again** repeats the same questions; **Back to settings** makes a new test;
**Focus on incorrect** opens Copy Area with just the cards you missed.
Grading is in `src/lib/study/test-score.ts` (pure and unit-tested): written
answers use the same comparison Learn and Written use. Results aren't saved.

The generator is in `src/lib/study/test-generator.ts` and the answering
flow in `src/lib/study/test-run.ts` (both unit-tested). The generator
returns exactly the requested count of each type, in a random order. With
more questions than cards, every card is used once before any repeats, and
never twice in a row. Multiple-choice options are the answer plus up to
three other definitions from the same set, none reading the same as the
answer or each other, so the right answer is never listed twice. A false
true/false statement pairs the term with another card's definition.

## Responsive layout

Below Tailwind's `md` breakpoint (768 px) the library's folder sidebar is a
drawer: a **Folders** button in the top bar opens it over the page
(`src/components/library/library-shell.tsx`). While it's open the page behind
it is `inert` (no taps, no tabbing, hidden from screen readers), focus moves
to its close button, and Escape, the close button, tapping the dimmed strip,
choosing a folder or widening the window all close it, with focus returning
to the **Folders** button. From `md` up it's the plain sidebar.

Study modes and the set pages fit down to 320 px. Long text can't push the
page sideways: grids use a single `grid-cols-1` column (the default
`auto` column grows to the longest unbroken word) and card text uses
`wrap-anywhere`, which, unlike `break-words`, also lets a long word shrink
its box. `e2e/responsive.spec.ts` visits every page and mode (and a whole test)
with very long titles and terms on the phone project and fails if anything
is wider than the screen, listing the elements that stick out.

## Empty and error states

- **Not found.** `src/app/not-found.tsx` covers unknown addresses and
  `src/app/library/not-found.tsx` a missing folder inside the library (the
  sidebar stays). A missing set, or someone else's, is the same page: "This
  page could not be found." with a link back to the library.
- **Something broke.** `src/app/error.tsx` (and `library/error.tsx`, which
  keeps the sidebar) catches a page that fails to load or render, with
  **Try again**; `global-error.tsx` covers the root layout itself. This
  Next version passes the boundary a `retry` function.
- **Failed saves.** Server actions turn an unexpected failure (the database
  is down, say) into "Something went wrong. Please try again." where the user
  was, with typed text kept, instead of an error page. The details go to the
  server log (`src/lib/failure.ts`). A record that no longer exists keeps
  its own message. Unit-tested in `src/lib/library/action-failures.test.ts`.
- **Empty.** A new library, an empty folder, a set with no terms, a search
  with no matches and the sidebar with no folders each say what's missing
  and what to do (the first two have a **Create your first set** button).

`e2e/states.spec.ts` visits each state, including a failing server (a
request that returns 500). A test that expects the browser to log errors on
purpose says so with the `allowConsoleErrors` fixture.

## Accessibility

`e2e/accessibility.spec.ts` runs [axe](https://github.com/dequelabs/axe-core)
(WCAG 2.0 and 2.1, levels A and AA) on every kind of page and on the states
that change colours or open overlays: sign-up with errors, the library with
its drawer open, the set pages and editor (also with errors), every study
mode before and after answering (green and red feedback, a wrong pair in
Matching, a flipped card), test results, the folder menu and the delete and
move dialogs. It fails on any serious or critical problem and prints what
and where. Set `AXE_VERBOSE=1` to print every finding, whatever its
severity. It waits for fades to finish first, since axe reads colours as
they are at that instant.

`e2e/keyboard.spec.ts` tabs through the pages and checks that whatever
takes focus shows a ring or outline (including the hidden radios in Test
mode, whose labels show it, and a flashcard, whose faces do), and drives
Matching, Test, Written and Copy Area from the keyboard alone.

What an automated check can't tell is whether a page _makes sense_ to a
screen reader or by keyboard. This has not been tried with a real screen
reader.

## Accounts and security

Sign-up allows one account per mailbox: anything from a "+" up to the "@" is
ignored when checking, so `a+one@x.com` is refused if `a@x.com` or
`a+two@x.com` exists. Logging in uses the exact address.

**Rate limits** (`src/lib/auth/rate-limit.ts`) count failed attempts over 15
minutes: 5 logins for one email from one address, 20 for one email from
anywhere, 100 from one address, 20 sign-ups from one address, and 5 wrong
current passwords on the account page. Successful ones don't count. The
counts are in the server's memory, so a restart clears them, and the address
comes from `x-forwarded-for`, so the app should run behind a proxy that
sets it.

**Account** (`/account`, from your name at the bottom of the library
sidebar): change your name or password (which signs out your other devices),
or delete the account and everything in it.

## Theme

The app follows the system's light or dark setting. The switch (top of the
library, set, account, login and sign-up pages) picks **Light**, **Dark** or
**System**, remembered in this browser. A small script in `<head>` applies it
before the first paint (`src/lib/theme.ts`, `src/components/theme.tsx`).

## Sharing

Sets are private by default. **Share** (on a set's page, or in its menu in the
library) shows the set's state. **Make set public** asks to confirm; **Copy
link** only works once it's public. Anyone with the link can view the set and
use every study mode without an account. Signed-in people can **Save a copy**,
choosing its title and folder; the copy is theirs, private, and separate from
the original. Signing up or logging in from a shared set comes back to it.
Visitors can't edit anything, and aren't told who made the set.

A public set's link is `/sets/<token>`, a random secret made each time the set
is made public, so an old link stays dead. The owner uses `/sets/<id>`; to
anyone else that address looks missing (signed out, it asks them to log in).
While someone else has a shared set open, the page checks every 30 seconds (and
when the tab is shown again) that the link still works.

## Library search

The search box in the library's top bar filters the sets on the current
page (All sets or one folder) as you type. It runs in the browser over the
sets the page already loaded, so there is no request per keystroke. A set
matches when its title contains every word typed, in any order, ignoring
case and accents (`src/lib/library/filter-sets.ts`, with unit tests). The
query is kept in the URL (`?q=`), so a refresh or Back restores it; switching
folders or pressing Escape clears it.

## Data access

Server code reads and writes data only through `src/lib/db/` (folders, sets,
pairs). Every function takes the signed-in user's `userId` and only sees that
user's records; another user's record behaves exactly like a missing one
(`null` from reads, `NotFoundError` from writes). These modules are marked
`server-only`, so importing them into a client component fails the build.

Forms change data through server actions in `src/lib/library/` (folder
create, rename and delete; set move, rename and delete). Each action checks
the session itself,
since server actions can be called directly, validates input with the zod
schemas next to it, and then refreshes the `/library` layout so the sidebar
counts stay current. Deleting a folder moves or deletes each of its sets, as
chosen in its dialog (see above); a deleted set takes its pairs with it.

## Project layout

```
src/app/            Routes (Next.js App Router)
src/components/ui/  shadcn/ui components
src/components/auth/ Sign-up, login and logout UI
src/components/library/ Library sidebar folder list, set list, folder dialogs
src/lib/library/    Library server actions and form schemas
src/app/library/    Library: layout (sidebar, top bar), All sets, folder pages
src/app/sets/       Set pages: create, edit, overview and study modes
src/components/study/ Study mode UI (Flashcards, Learn, Written, Copy Area, Matching, Test)
src/lib/study/      Study mode logic: pure reducers and answer checking
src/components/sets/ The set editor
src/lib/            Shared logic; unit tests sit next to the code as *.test.ts
src/lib/db/         Data-access layer (the only code that queries Prisma)
src/lib/auth/       Auth server actions, form schemas, password hashing, session helpers
src/auth.ts         Auth.js configuration
src/proxy.ts        Redirects logged-out visitors to /login
src/test/           Vitest setup helpers
src/generated/      Generated Prisma client (not committed)
prisma/             Prisma schema and migrations
e2e/                Playwright tests
```
