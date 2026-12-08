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

   This creates `demo@example.com` with password `demo-password`, a
   "Languages" folder and a "French basics" set.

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

## Scripts

| Command                | What it does                        |
| ---------------------- | ----------------------------------- |
| `npm run dev`          | Start the dev server on port 3000   |
| `npm run build`        | Production build                    |
| `npm start`            | Run the production build            |
| `npm run lint`         | ESLint                              |
| `npm run format`       | Format all files with Prettier      |
| `npm run format:check` | Report files that are not formatted |
| `npm test`             | Unit tests (Vitest), run once       |
| `npm run test:watch`   | Unit tests in watch mode            |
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

## Project layout

```
src/app/            Routes (Next.js App Router)
src/components/ui/  shadcn/ui components
src/lib/            Shared logic; unit tests sit next to the code as *.test.ts
src/generated/      Generated Prisma client (not committed)
prisma/             Prisma schema and migrations
e2e/                Playwright tests
```
