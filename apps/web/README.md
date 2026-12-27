# Web

Next.js 16 App Router frontend for OneDev. Dark developer dashboard built with Tailwind CSS v4, shadcn-style UI primitives, Zustand, and `lucide-react`.

## Pages

| Route | Purpose |
| --- | --- |
| `/` | OAuth-only sign-in (GitHub / Google) and product overview |
| `/dashboard` | Workspace stats, recent repositories, and recent analyses |
| `/installations` | GitHub App installations with install and queued sync actions |
| `/repositories` | Searchable repository list |
| `/repositories/[id]` | Repository details, chat-style analysis composer, analysis history, pull requests |
| `/pull-requests/[id]` | PR details, reviews list, queue review form |
| `/reviews/[id]` | Review progress, score, recommendation, findings, post-to-GitHub action |

## Setup

Install dependencies from the repo root:

```bash
bun install
```

Run the API, worker, and web app in separate terminals:

```bash
cd apps/api && bun run dev       # API (apps/api/.env PORT=8080)
cd apps/worker && bun run dev    # worker + Sarvam/GitHub jobs
cd apps/web && bun run dev       # Next.js on http://localhost:3000
```

`apps/web` reads configuration through `next.config.ts`:

- `API_URL` — API origin that Next.js rewrites `/api/auth/*` and `/api/v1/*` to. Defaults to `http://localhost:8080`. Copy `.env.example` to `.env` to override.
- `NEXT_PUBLIC_API_URL` — optional direct API origin used by `src/lib/api.ts` instead of the same-origin proxy. Leave unset to use the rewrite proxy (recommended; avoids cross-origin cookies/CORS).

Keep auth and API origins aligned:

- API server: `WEB_ORIGIN=http://localhost:3000` (already set in `apps/api/.env`).
- Auth package: `BETTER_AUTH_URL` must match the API origin reachable by the browser, e.g. `http://localhost:8080` when `PORT=8080` in `apps/api/.env`. OAuth providers should use `{BETTER_AUTH_URL}/api/auth/callback/github` and `{BETTER_AUTH_URL}/api/auth/callback/google` as callback URLs.
- OAuth-only auth is enforced by the backend; the frontend exposes no email/password forms.

## API integration

- `src/lib/api.ts` is the typed API client for `/api/v1` routes and always sends `credentials: "include"`.
- `src/lib/types.ts` mirrors the API response shapes (including serialized `prId` strings and date strings).
- `src/lib/store/auth-store.ts` wraps the shared `auth/client` Better Auth client with Zustand for session state, social sign-in, and sign-out.
- `src/lib/store/toast-store.ts` powers transient success/error notifications.
- `/installations` includes an **Install GitHub App** button that calls `POST /api/v1/installations/github/install` and redirects to GitHub. On return via the setup callback (`?installed=1`), the page shows a toast and reloads the synced installation list.
- Review detail pages poll active jobs (`PENDING`, `QUEUED`, `RUNNING`) every 2–2.5 seconds and stop once the job reaches a terminal state. The repository chat polls active analysis runs the same way.
- Repository analysis creation accepts an optional commit SHA (blank uses the latest commit on the default branch) plus an optional prompt (1–5000 chars, trimmed). On `/repositories/[id]`, prompts are sent from a ChatGPT/Claude-style chat window that polls newly queued runs and renders the worker's full answer (summary, architecture, findings, and run details) inline; selecting an entry in the sidebar's analysis history loads that full run into the same chat window. Pull request review creation asks for an optional head SHA plus an optional prompt. Multiple analyses/reviews can run for the same commit, so a new prompt is never blocked by an earlier run.
- Review detail queues `POST /api/v1/reviews/:id/post-github` only for completed reviews and polls until `postedToGithubAt`/`githubReviewId` is recorded.

## Scripts

```bash
bun run dev          # next dev on port 3000
bun run build        # production build
bun run start        # serve production build on port 3000
bun run test         # Bun tests in apps/web/tests
bun run check-types  # next typegen && tsc --noEmit
```

From the repo root, use `bun run test` and `bun run check-types` (Turborepo runs each workspace in its own process).
