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
- [ ] **7.3 Accessibility pass.** Keyboard navigation for all modes, labels on inputs, color contrast on the green and fade states.
  - _Done when:_ an axe check in Playwright reports no serious issues on the main pages.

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

---

## Open items

- Test mode defaults: 10 questions, all four types on, split roughly evenly. Users can change the count (5 to 50) and turn types on or off. If a set has fewer than 4 pairs, multiple choice is skipped and the count is capped at the set size. True/false questions are assigned true or false at random, with no minimum or maximum for either.
