# Worker

Background job processor for OneDev. Consumes pg-boss jobs enqueued by the API and performs GitHub, git, indexing, Sarvam AI LLM, and review-posting work.

## Jobs

| Job | Payload | Work |
| --- | --- | --- |
| `sync-installation` | `{ githubInstallationId }` | Fetch installation repositories from GitHub and upsert `Repository` rows. |
| `index-repository` | `{ repositoryId, commitSha? }` | Clone/check out the commit, build a repository index, and cache it. |
| `analyze-repository` | `{ repositoryAnalysisId }` | Generate architecture analysis and findings with Sarvam AI, then persist results. |
| `review-pull-request` | `{ pullRequestReviewId }` | Fetch the PR diff, generate summary/score/recommendation/findings, and persist them. |
| `post-github-review` | `{ pullRequestReviewId }` | Post a completed review (inline comments + summary) to GitHub idempotently. |

Job payloads contain only IDs/refs. Handlers reload authoritative state from Postgres before doing work, and status updates are retry-safe.

## User prompts

- `POST /api/v1/repositories/:id/analyses` accepts an optional `prompt` (1–5000 chars) alongside optional `commitSha`; when `commitSha` is omitted the API resolves the latest commit on the repository default branch.
- `POST /api/v1/pull-requests/:id/reviews` accepts an optional `prompt` alongside optional `headSha`.
- Prompts are stored on `RepositoryAnalysis.prompt` / `PullRequestReview.prompt`.
- The worker uses the stored prompt as the primary task and appends repository/PR context; if omitted it falls back to a default task.
- Custom prompts can ask questions or request descriptions/explanations. The full answer is returned in `summary` (shown as "Prompt response" in the UI), while score/recommendation/findings are best-effort supporting data.
- Multiple analyses/reviews can be created for the same commit, so different prompts can be run without the first result blocking later runs.

## Setup

Copy `.env.example` to `.env` and fill in:

- `DATABASE_URL`
- `GITHUB_APP_ID` + `GITHUB_APP_PRIVATE_KEY` (or `GITHUB_APP_PRIVATE_KEY_PATH`)
- `SARVAM_API_KEY` (optional overrides: `SARVAM_MODEL`, `SARVAM_BASE_URL`, token limits and retry settings)

The same GitHub App credentials (`GITHUB_APP_ID`, private key, optional `GITHUB_APP_SLUG`) must also be configured in `apps/api/.env` for the install/callback flow. See `apps/api/README.md` for the GitHub App Setup URL and permissions.

The worker calls Sarvam AI at `POST {SARVAM_BASE_URL}/chat/completions` with the `api-subscription-key` header. The default model is `sarvam-105b`.

Apply the database migration that adds GitHub posting fields to `PullRequestReview`:

```bash
cd packages/database
bunx prisma migrate dev
```

## Run

```bash
cd apps/worker
bun run dev
# or
bun run start
```

Run tests from the worker workspace, or use the root Turborepo command:

```bash
cd apps/worker && bun test
# or from repo root
bun run test
```

Do not run bare `bun test` at the repo root because workspace module mocks can collide in one Bun process.

## Implementation notes

- `src/services/llm.ts` sends structured JSON-schema requests to Sarvam AI, retries transient errors, validates output with Zod, and returns token usage/model metadata.
- `src/services/github.ts` generates GitHub App JWTs, caches installation access tokens, lists repos, fetches PR diffs, and creates/lists reviews and comments.
- `src/services/git.ts` uses the system `git` binary via `Bun.spawn` and always cleans temporary checkouts in `finally`.
- `src/services/indexer.ts` builds a compact index (tree, languages, manifests, source excerpts) and caches it under `WORKER_CACHE_DIR/indexes/<repositoryId>/<commitSha>.json`.
- `src/utils/diff.ts` maps new-file diff line numbers so review comments are only posted inline when the line exists in the diff; other findings are included in the review summary body.
- Reviews use a marker in the GitHub review body (`<!-- onedev-review:<reviewId> -->`) plus `githubReviewId` / `postedToGithubAt` columns to avoid duplicate posts on retries.
