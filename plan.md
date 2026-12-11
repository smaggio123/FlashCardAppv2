# Flashcard App: Task Plan

Rebuild of the Spring Boot + React flashcard app as a single Next.js project.

## Stack

- **Framework:** Next.js (App Router) + TypeScript
- **UI:** Tailwind CSS + shadcn/ui
- **Database:** PostgreSQL + Prisma
- **Auth:** Auth.js (credentials provider, database sessions)
- **Validation:** Zod
- **Tests:** Vitest (logic), Playwright (study flows)
- **Hosting:** Coolify (Docker build, Coolify-managed Postgres, HTTPS via Coolify proxy)

## Ground rules

- Every task ends with a working app and passing tests for what it touched.
- The client never sends `userId`. The server gets the user from the session.
- Scoring, timers, and matching logic live in pure functions with unit tests, separate from UI components.

---

## Phase 0: Project setup

- [x] **0.1 Create the Next.js project.** `create-next-app` with TypeScript, App Router, Tailwind, ESLint, `src/` directory.
  - _Done when:_ `npm run dev` shows the default page.
- [x] **0.2 Add shadcn/ui.** Initialize it and add button, input, dialog, dropdown-menu, card, toast.
  - _Done when:_ a test button renders with the shadcn style.
- [x] **0.3 Add tooling.** Prettier, Vitest, Playwright, and a `.env.example` file.
  - _Done when:_ `npm test` and `npm run test:e2e` each run and pass on a placeholder test.
- [x] **0.4 Local Postgres with Docker Compose.** Matches the Coolify Postgres setup.
  - _Done when:_ `docker compose up -d` starts a database the app can reach.
- [x] **0.5 Git repo and first commit.** Add `.gitignore`, README with setup steps.
  - _Done when:_ a clean clone can run the app by following the README.

## Phase 1: Data model

- [x] **1.1 Prisma schema.** Models: `User`, `Folder`, `Set`, `Pair`.
  - `Folder` belongs to `User`. `Set` belongs to `Folder`. `Pair` belongs to `Set` only (no duplicated `userId` or `folderId`).
  - Text fields use `String` with no short length limits. Folder names are capped in Zod, not the database.
  - _Done when:_ `prisma migrate dev` creates the tables.
- [x] **1.2 Seed script.** Creates a demo user, folder, set, and pairs.
  - _Done when:_ `npm run db:seed` runs cleanly and can run twice.
- [x] **1.3 Data-access layer.** Functions in `src/lib/db/` for folders, sets, and pairs. Each one takes a `userId` and checks ownership.
  - _Done when:_ unit tests show a user cannot read or change another user's folder or set.

## Phase 2: Authentication

- [x] **2.1 Auth.js setup.** Credentials provider, database sessions, Prisma adapter.
  - _Done when:_ an Auth.js session is created on sign-in.
- [x] **2.2 Sign-up and login pages.** Passwords hashed with argon2 or bcrypt. Zod validation on both forms.
  - _Done when:_ a new user can sign up, log out, and log back in. Wrong passwords are rejected.
- [x] **2.3 Route protection.** Middleware sends logged-out users to login for everything except auth pages.
  - _Done when:_ visiting `/library` while logged out redirects to login.
- [x] **2.4 Auth tests.** Playwright test covers sign-up, login, logout, and redirect.
  - _Done when:_ the test passes in CI or locally.

## Phase 3: Library and folders

- [x] **3.1 Library page layout.** Left sidebar with folder list, top bar with search, main area with set list. Matches the wireframe.
  - _Done when:_ the page renders for a logged-in user with seeded data.
- [x] **3.2 Folder CRUD.** Create, rename, delete. Delete asks for confirmation.
  - _Done when:_ Playwright test creates, renames, and deletes a folder.
- [x] **3.3 Set list actions.** Per-set menu: move to folder, rename, delete.
  - _Done when:_ moving a set updates the list without a page reload.
- [x] **3.4 Search.** Filters sets by title as you type.
  - _Done when:_ a unit test covers the filter, and the UI updates on input.

## Phase 4: Sets and editing

- [x] **4.1 Create set page.** Title field, term and definition rows, add and remove row buttons, save.
  - _Done when:_ a set with 3 pairs saves and reloads with the same content.
- [x] **4.2 Edit set page.** Same editor, loaded from the database. Reorder pairs with drag handles or up and down buttons.
  - _Done when:_ edits persist after reload.
- [x] **4.3 Delete set.** Confirmation dialog, cascades to its pairs.
  - _Done when:_ Playwright test confirms the set and its pairs are gone.
- [x] **4.4 Set overview page.** Title, study-mode buttons (Flashcards, Learn, Copy Area, Written, Matching, Test), and the term list.
  - _Done when:_ each button links to its mode's route.

## Phase 5: Study modes

Each mode is a route under `/sets/[setId]/study/[mode]`.

- [x] **5.1 Flashcards.** One card at a time, click or key to flip, arrows to move between cards.
  - _Done when:_ arrow keys and space bar both work.
- [x] **5.2 Learn.** Shows the definition, user types the term. A "Show" button reveals the answer. Typed answers are compared case-insensitively with trimmed whitespace.
  - _Done when:_ a Vitest test covers the comparison function.
- [x] **5.3 Written.** User types the correct term or definition. Hint button. On a wrong answer, the user must copy the correct text before moving on.
  - _Done when:_ the copy-to-continue step is enforced in a Playwright test.
- [x] **5.4 Copy Area.** The term disappears while the user types. A timer starts on typing and resets on each keystroke. When the timer ends, the term shows again. A correct answer turns the border green.
  - _Done when:_ the timer logic is a pure function with unit tests for reset, expiry, and correct-answer behavior. The UI test covers one full cycle.
- [x] **5.5 Matching.** Click a term, then a definition. A correct pair fades out. A wrong pair deselects the term and keeps the definition selected. The set advances when all pairs are matched.
  - _Done when:_ matching state is a pure reducer with unit tests.
- [x] **5.6 Matching settings.** Choose which pairs to include and how many per round.
  - _Done when:_ settings change the set of pairs used in the next round.

## Phase 6: Test mode

- [x] **6.1 Question generator.** Builds a test from a set. Question types: true/false, multiple choice, matching, written. Pick the mix and count in settings.
  - _Done when:_ a Vitest test checks that the generator returns the requested count and types.
- [x] **6.2 True/false and multiple choice.** Four options for multiple choice, using pairs from the same set as distractors.
  - _Done when:_ distractors never include the correct answer.
- [x] **6.3 Matching and written questions.** Reuse the matching reducer and the written check from Phase 5.
  - _Done when:_ both question types reach the same grading as their study-mode versions.
- [x] **6.4 Grading and results.** Pure scoring function. Results page shows score, per-question review, and a retry button.
  - _Done when:_ a Vitest test covers scoring for each question type.

## Phase 7: Polish

- [x] **7.1 Responsive layout.** Sidebar collapses to a drawer on small screens. Study modes work on a phone.
  - _Done when:_ Playwright runs on a mobile viewport and passes.
- [x] **7.2 Empty and error states.** Empty folders, empty sets, failed saves, and not-found pages all have a clear message.
  - _Done when:_ each state is visible in a manual check.
- [x] **7.3 Accessibility pass.** Keyboard navigation for all modes, labels on inputs, color contrast on the green and fade states.
  - _Done when:_ an axe check in Playwright reports no serious issues on the main pages.

## Open items

- Test mode defaults: 10 questions, all four types on, split roughly evenly. Users can change the count (5 to 50) and turn types on or off. If a set has fewer than 4 pairs, multiple choice is skipped and the count is capped at the set size. True/false questions are assigned true or false at random, with no minimum or maximum for either.

---

# Round 2 (agreed from the follow-up review)

Deployment (Phase 8) comes last, after another round of follow-ups.

## Phase 9: Data groundwork

- [x] **9.1 Keep pair IDs on save.** The editor sends each pair's ID; saving updates, adds and removes rows instead of replacing all.
  - _Done when:_ a database test shows an edited pair keeps its ID.
- [x] **9.2 New limits and unique folder names.** Folder names 50, set titles 100, 250 pairs per set. Terms and definitions keep their limits. Folder names unique per user, ignoring case; existing duplicates are renamed by the migration.
  - _Done when:_ tests cover each limit and a duplicate name.
- [x] **9.3 Default folder.** New accounts get "My sets" (can be renamed, not deleted); existing accounts are left as they are. The create page can make a new folder.
  - _Done when:_ a new user can save a set without visiting the library first.

## Phase 10: Library

- [x] **10.1 Folder menu in the sidebar.** "…" to the right of the set count (rename, delete).
  - _Done when:_ both work from the sidebar, on desktop and phone.
- [x] **10.2 Delete-folder dialog.** Lists the sets as links that open in a new tab; choose per set whether to move it (and where) or delete it.
  - _Done when:_ Playwright covers a mix of moved and deleted sets.
- [x] **10.3 Sort by last opened.**
  - _Done when:_ opening a set moves it to the top.
- [x] **10.4 Search in the URL**, cleared when switching folders.
  - _Done when:_ a refresh keeps the search.

## Phase 11: Editor

- [x] **11.1 Case and accent checks per pair**, both off by default, with a "set all" switch, plus a way to type accented letters in answer boxes. Used by Learn, Written, Copy Area and Test.
  - _Done when:_ unit tests cover each combination.
- [x] **11.2 Unsaved changes warning.**
  - _Done when:_ leaving or refreshing with changes asks first.
- [x] **11.3 Drag to reorder** (the up and down buttons stay for keyboards).
  - _Done when:_ a dragged order persists.

## Phase 12: Study modes

- [x] **12.1 Flashcards on the set page**, between the mode buttons and the term list, with ✓/✗ after flipping, a results screen, and "study missed" or "start over". Include shuffle and definition side up. Results last until the session ends and aren't saved to the account. Remove the Flashcards button and redirect its old route.
  - _Done when:_ a full round and a missed-only round pass in Playwright.
- [x] **12.2 Learn:** shuffle, answer with term or definition, "I was right".
  - _Done when:_ reducer tests cover all three.
- [x] **12.3 Written:** each hint reveals about a quarter of the answer (1 to 3 words, or 2 letters of a single word), stopping around 60%. Written and Learn default to typing the definition.
  - _Done when:_ unit tests cover the reveal steps and the cap.
- [x] **12.4 Copy Area:** pause about a second after typing before the countdown shows; type term or definition; timer saved to the account.
  - _Done when:_ timer tests cover the pause, and the setting survives a new login.
- [x] **12.5 Matching:** label "Max pairs used per round".
  - _Done when:_ the settings panel shows it.

## Phase 13: Test mode

- [x] **13.1 Cancel test** with a confirmation. A test stays active until it is finished or cancelled.
  - _Done when:_ cancelling returns to the settings, and leaving and coming back resumes the test.
- [x] **13.2 Jump to a question**, showing which are answered. Questions can be skipped, with a warning before finishing.
  - _Done when:_ any question can be reached in one click.
- [x] **13.3 Matching settings:** number of matching questions and pairs in each; a point per pair.
  - _Done when:_ generator and scoring tests cover it.
- [x] **13.4 Optional countdown timer**, with a short note that the test ends at zero and unanswered questions score nothing.
  - _Done when:_ running out of time shows the results.

## Phase 14: Sharing

- [x] **14.1 Public and private sets**, private by default.
  - _Done when:_ database tests show private sets stay hidden from others.
- [x] **14.2 Share link:** "Share" in the set menu copies the link; visitors can view, study and save a copy.
  - _Done when:_ Playwright covers a second user and a signed-out visitor.

## Phase 15: Accounts and security

- [x] **15.1 Rate limiting** on login and sign-up.
  - _Done when:_ repeated failures are refused.
- [x] **15.2 Account page:** change name or password, delete account.
  - _Done when:_ deleting removes all of the user's data.

## Phase 16: Extras

- [x] **16.1 Dark theme.**
  - _Done when:_ the axe checks pass in both themes.

## Phase 17: Follow-up review

- [ ] **17.1 Go through new follow-ups** and plan any changes before deploying.
  - _Done when:_ followup.md has nothing left to decide.

## Phase 18: Test mode changes

- [x] **18.1 Settings layout.** "Pairs in each matching question" sits between "Matching" and "Written". The time limit input is on the same line as "Time limit", with "Minutes" to its right.
  - _Done when:_ the settings match this on desktop and phone.
- [x] **18.2 Leaving ends the test.** Replaces the resume behaviour from 13.1. Leaving the test page asks to confirm, then throws the test away (no score). Refresh and closing the tab show the browser's own warning.
  - _Done when:_ Playwright covers staying and leaving, and coming back shows the settings.
- [x] **18.3 Matching by linking.** The user links each term to a definition. Every option stays on screen and links can be changed. Nothing is marked until the test is graded, with a point for each correct link (this replaces the minus-per-wrong-try scoring).
  - _Done when:_ tests cover linking, relinking and scoring, and it works by keyboard and touch.
- [x] **18.4 Written question direction.** Drop-downs set how many written questions must ask for the term and how many for the definition; any left over are random.
  - _Done when:_ generator tests cover each combination.
- [x] **18.5 "Focus on incorrect".** A button on the results opens Copy Area with only the missed and unanswered cards (for matching, only the wrong pairs).
  - _Done when:_ Playwright shows only the missed cards, and normal Copy Area progress is untouched.

## Phase 19: Sharing changes

- [ ] **19.1 Share dialog.** The button reads "Make private" or "Make set public". "Copy link" is disabled while the set is private and never makes it public. "Make set public" turns into "Make public" (red) and "Cancel" (normal).
  - _Done when:_ Playwright covers confirming and cancelling.
- [ ] **19.2 Secret share links.** The link uses a random token instead of the set's ID, and a set gets a new one each time it's made public, so old links stay dead.
  - _Done when:_ database tests show an old link doesn't work after private then public.
- [ ] **19.3 "Save a copy" dialog**, with the title and folder filled in and editable.
  - _Done when:_ the copy is saved with the chosen title and folder.
- [ ] **19.4 Keep the set through sign-up.** Signing up from a shared set returns to it, as logging in does.
  - _Done when:_ Playwright covers a visitor who signs up and saves a copy.
- [ ] **19.5 Check it's still shared.** While a visitor has a shared set open, ask the server now and then (about every 30 seconds, and when the tab is shown again), and say so if it's no longer shared.
  - _Done when:_ Playwright shows the message after the owner makes the set private.

## Phase 20: Accounts and study modes

- [ ] **20.1 No duplicate "+" addresses.** Sign-up is refused if an account has the same address once any "+..." part is removed, including the plain address.
  - _Done when:_ tests cover `a@x.com`, `a+one@x.com` and `a+two@x.com`; existing accounts can still log in.
- [ ] **20.2 Written "Start over?" warning** when switching "Answer with" part way through.
  - _Done when:_ it behaves like Learn's.
- [ ] **20.3 Copy Area length in the browser too.** Visitors keep theirs in local storage, and an account with none saved picks up the browser's value.
  - _Done when:_ the length survives a refresh when signed out.

## Phase 8: Deploy to Coolify

- [ ] **8.1 Production Dockerfile.** Multi-stage build, Next.js `output: "standalone"`, runs `prisma migrate deploy` on start.
  - _Done when:_ the image builds and runs locally against the Docker Compose database.
- [ ] **8.2 Coolify Postgres.** Create the database service in Coolify. Back it up on a schedule.
  - _Done when:_ a backup has been restored once to confirm it works.
- [ ] **8.3 Coolify app.** Connect the Git repo, set environment variables (`DATABASE_URL`, `AUTH_SECRET`, `AUTH_URL`), and attach a domain with HTTPS.
  - _Done when:_ the production site loads over HTTPS and sign-up works.
- [ ] **8.4 Health check.** A `/api/health` route that checks the database.
  - _Done when:_ Coolify marks the app healthy and restarts it if the check fails.
- [ ] **8.5 Deploy on push.** Enable auto-deploy on the main branch.
  - _Done when:_ a commit to main deploys without manual steps.

## Later (not scheduled)

- Email verification and password reset: needs a domain and an email service.
- A separate database for Playwright.
