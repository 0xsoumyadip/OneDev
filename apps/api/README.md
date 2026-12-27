# API

Express control-plane API for OneDev. Handles Better Auth sessions, validation, database reads/writes, and enqueues background jobs for the worker.

## GitHub App installation flow

OneDev uses a GitHub App for repository access. Users install it from `/installations` in the web app:

1. `POST /api/v1/installations/github/install` (authenticated) creates a short-lived HMAC-signed state for the current user and returns `https://github.com/apps/<slug>/installations/new?state=...`.
2. GitHub redirects to `GET /api/v1/installations/github/callback?installation_id=...&setup_action=install&state=...` after the user approves the installation.
3. The callback verifies the signed state, looks up the installation via the GitHub App API (`GET /app/installations/{installation_id}` using an App JWT), upserts `GithubInstallation` for that user, enqueues a `sync-installation` job, and redirects to `WEB_ORIGIN/installations?installed=1`.

### Configuration

Configure these in `apps/api/.env` (copy `.env.example`):

- `PORT` (default `8080`)
- `WEB_ORIGIN` (e.g. `http://localhost:3000`)
- `DATABASE_URL`
- `GITHUB_APP_ID`
- `GITHUB_APP_PRIVATE_KEY_PATH` (preferred) or `GITHUB_APP_PRIVATE_KEY` (inline PEM)
- `GITHUB_APP_SLUG` (optional; looked up from GitHub when omitted)
- `GITHUB_API_BASE_URL` (default `https://api.github.com`)
- `BETTER_AUTH_SECRET` from `packages/auth/.env` is used to sign install state unless `GITHUB_APP_STATE_SECRET` is set

In the GitHub App settings, set:

- **Homepage URL**: `http://localhost:3000`
- **Setup URL**: `http://localhost:8080/api/v1/installations/github/callback`
- **Redirect on update**: enabled

The GitHub App needs repository permissions for **Contents** (read), **Pull requests** (read/write), and **Metadata** (read).

### Run

```bash
bun run dev
```

### Tests and types

```bash
bun test
bun run check-types
```

From the repo root, use `bun run test` and `bun run check-types` (Turborepo runs each workspace in its own process).
