import { createSign } from "node:crypto";
import { getGithubConfig } from "../config";

export class GitHubApiError extends Error {
  status: number;
  body: string;
  code?: string;
  requestId?: string;

  constructor(
    message: string,
    options: {
      status: number;
      body: string;
      code?: string;
      requestId?: string;
    },
  ) {
    super(message);
    this.name = "GitHubApiError";
    this.status = options.status;
    this.body = options.body;
    this.code = options.code;
    this.requestId = options.requestId;
  }
}

export interface GitHubRepository {
  id: number;
  name: string;
  full_name: string;
  private: boolean;
  html_url: string;
  description: string | null;
  default_branch: string;
  language: string | null;
}

export interface GitHubPullRequestReview {
  id: number;
  body: string | null;
  html_url?: string;
}

export interface GitHubPullRequestReviewComment {
  id: number;
  path: string;
  line?: number | null;
  original_line?: number | null;
  body?: string | null;
}

export interface CreateGitHubReviewPayload {
  commit_id: string;
  body: string;
  event: "APPROVE" | "COMMENT" | "REQUEST_CHANGES";
  comments?: Array<{
    path: string;
    line: number;
    side: "RIGHT";
    body: string;
  }>;
}

interface CachedInstallationToken {
  token: string;
  expiresAt: number;
}

const installationTokenCache = new Map<string, CachedInstallationToken>();

export function clearGitHubTokenCache(): void {
  installationTokenCache.clear();
}

export function createGitHubAppJwt(
  appId: string,
  privateKey: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  const header = Buffer.from(
    JSON.stringify({ alg: "RS256", typ: "JWT" }),
  ).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      iat: nowSeconds - 60,
      exp: nowSeconds + 9 * 60,
      iss: appId,
    }),
  ).toString("base64url");
  const signingInput = `${header}.${payload}`;
  const signer = createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(privateKey).toString("base64url");

  return `${signingInput}.${signature}`;
}

function getHeaders(token: string, accept: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: accept,
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "onedev-worker",
  };
}

function parseGitHubErrorBody(body: string): {
  message: string;
  code?: string;
  requestId?: string;
} {
  try {
    const parsed = JSON.parse(body) as {
      message?: string;
      code?: string;
      request_id?: string;
    };

    return {
      message: parsed.message || body.slice(0, 500),
      code: parsed.code,
      requestId: parsed.request_id,
    };
  } catch {
    return { message: body.slice(0, 500) };
  }
}

async function githubRequest(
  path: string,
  token: string,
  init: RequestInit = {},
  options: { accept?: string; timeoutMs?: number } = {},
): Promise<Response> {
  const config = getGithubConfig();
  const response = await fetch(`${config.apiBaseUrl}${path}`, {
    ...init,
    headers: {
      ...getHeaders(token, options.accept ?? "application/vnd.github+json"),
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(init.headers as Record<string, string> | undefined),
    },
    signal: AbortSignal.timeout(options.timeoutMs ?? 30_000),
  });

  if (!response.ok) {
    const body = await response.text();
    const parsed = parseGitHubErrorBody(body);

    throw new GitHubApiError(
      `GitHub API request failed (${response.status}): ${parsed.message}`,
      {
        status: response.status,
        body,
        code: parsed.code,
        requestId: parsed.requestId,
      },
    );
  }

  return response;
}

export async function getInstallationAccessToken(
  installationId: string,
): Promise<string> {
  const cached = installationTokenCache.get(installationId);

  if (cached && cached.expiresAt - Date.now() > 60_000) {
    return cached.token;
  }

  const config = getGithubConfig();
  const jwt = createGitHubAppJwt(config.appId, config.privateKey);
  const response = await fetch(
    `${config.apiBaseUrl}/app/installations/${encodeURIComponent(installationId)}/access_tokens`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwt}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "onedev-worker",
      },
      signal: AbortSignal.timeout(30_000),
    },
  );

  const body = await response.text();

  if (!response.ok) {
    const parsed = parseGitHubErrorBody(body);

    throw new GitHubApiError(
      `Unable to create GitHub installation token (${response.status}): ${parsed.message}`,
      {
        status: response.status,
        body,
        code: parsed.code,
        requestId: parsed.requestId,
      },
    );
  }

  let data: { token?: string; expires_at?: string };

  try {
    data = JSON.parse(body) as { token?: string; expires_at?: string };
  } catch {
    throw new GitHubApiError("GitHub installation token response was invalid JSON", {
      status: response.status,
      body,
    });
  }

  if (!data.token) {
    throw new GitHubApiError("GitHub installation token response did not include a token", {
      status: response.status,
      body,
    });
  }

  const expiresAt = data.expires_at
    ? new Date(data.expires_at).getTime()
    : Date.now() + 55 * 60 * 1000;

  installationTokenCache.set(installationId, {
    token: data.token,
    expiresAt,
  });

  return data.token;
}

export async function listInstallationRepositories(
  token: string,
): Promise<GitHubRepository[]> {
  const repositories: GitHubRepository[] = [];
  let page = 1;

  while (true) {
    const response = await githubRequest(
      `/installation/repositories?per_page=100&page=${page}`,
      token,
      { method: "GET" },
    );
    const data = (await response.json()) as {
      total_count?: number;
      repositories?: GitHubRepository[];
    };
    const pageRepositories = data.repositories ?? [];
    repositories.push(...pageRepositories);

    if (
      pageRepositories.length < 100 ||
      (typeof data.total_count === "number" &&
        repositories.length >= data.total_count)
    ) {
      break;
    }

    page += 1;

    if (page > 100) {
      throw new Error("GitHub repository pagination exceeded 100 pages");
    }
  }

  return repositories;
}

export interface GitHubRepoRef {
  owner: string;
  repo: string;
}

export function parseGitHubRepoUrl(repositoryUrl: string): GitHubRepoRef {
  let url: URL;

  try {
    url = new URL(repositoryUrl);
  } catch {
    throw new Error(`Invalid GitHub repository URL: ${repositoryUrl}`);
  }

  const segments = url.pathname
    .split("/")
    .map((segment) => decodeURIComponent(segment))
    .filter(Boolean);

  if (segments.length < 2) {
    throw new Error(`Invalid GitHub repository URL: ${repositoryUrl}`);
  }

  const owner = segments[0]!;
  const repo = segments[1]!.replace(/\.git$/, "");

  if (!repo) {
    throw new Error(`Invalid GitHub repository URL: ${repositoryUrl}`);
  }

  return { owner, repo };
}

export async function getPullRequestDiff(
  token: string,
  owner: string,
  repo: string,
  baseSha: string,
  headSha: string,
): Promise<string> {
  const response = await githubRequest(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/compare/${encodeURIComponent(baseSha)}...${encodeURIComponent(headSha)}`,
    token,
    { method: "GET" },
    {
      accept: "application/vnd.github.v3.diff",
      timeoutMs: 60_000,
    },
  );

  return response.text();
}

export async function listPullRequestReviews(
  token: string,
  owner: string,
  repo: string,
  prNumber: number,
): Promise<GitHubPullRequestReview[]> {
  const reviews: GitHubPullRequestReview[] = [];
  let page = 1;

  while (true) {
    const response = await githubRequest(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${prNumber}/reviews?per_page=100&page=${page}`,
      token,
      { method: "GET" },
    );
    const pageReviews = (await response.json()) as GitHubPullRequestReview[];
    reviews.push(...pageReviews);

    if (pageReviews.length < 100) {
      break;
    }

    page += 1;

    if (page > 100) {
      throw new Error("GitHub review pagination exceeded 100 pages");
    }
  }

  return reviews;
}

export async function createPullRequestReview(
  token: string,
  owner: string,
  repo: string,
  prNumber: number,
  payload: CreateGitHubReviewPayload,
): Promise<GitHubPullRequestReview> {
  const response = await githubRequest(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${prNumber}/reviews`,
    token,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );

  return (await response.json()) as GitHubPullRequestReview;
}

export async function listPullRequestReviewComments(
  token: string,
  owner: string,
  repo: string,
  prNumber: number,
  reviewId: number,
): Promise<GitHubPullRequestReviewComment[]> {
  const comments: GitHubPullRequestReviewComment[] = [];
  let page = 1;

  while (true) {
    const response = await githubRequest(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${prNumber}/reviews/${reviewId}/comments?per_page=100&page=${page}`,
      token,
      { method: "GET" },
    );
    const pageComments = (await response
      .json()) as GitHubPullRequestReviewComment[];
    comments.push(...pageComments);

    if (pageComments.length < 100) {
      break;
    }

    page += 1;

    if (page > 100) {
      throw new Error("GitHub review comment pagination exceeded 100 pages");
    }
  }

  return comments;
}
