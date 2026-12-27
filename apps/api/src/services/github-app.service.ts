import {
  createHmac,
  createSign,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { readFileSync } from "node:fs";

const INSTALL_STATE_TTL_MS = 10 * 60 * 1000;
const APP_JWT_TTL_SECONDS = 9 * 60;

export interface GithubAppConfig {
  appId: string;
  privateKey: string;
  slug: string | null;
  apiBaseUrl: string;
}

export interface GithubInstallationDetails {
  installationId: string;
  accountLogin: string;
  accountType: "USER" | "ORGANIZATION";
}

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`${name} is not set`);
  }

  return value;
}

export function getGithubAppConfig(): GithubAppConfig {
  const appId = requiredEnv("GITHUB_APP_ID");
  const inlineKey = process.env.GITHUB_APP_PRIVATE_KEY?.trim();
  let privateKey: string;

  if (inlineKey) {
    privateKey = inlineKey.replace(/\\n/g, "\n");
  } else {
    const keyPath = requiredEnv("GITHUB_APP_PRIVATE_KEY_PATH");

    try {
      privateKey = readFileSync(keyPath, "utf8");
    } catch (error) {
      throw new Error(
        `Unable to read GITHUB_APP_PRIVATE_KEY_PATH: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  if (!privateKey.includes("BEGIN") || !privateKey.includes("PRIVATE KEY")) {
    throw new Error("GitHub App private key is not a valid PEM key");
  }

  return {
    appId,
    privateKey,
    slug: process.env.GITHUB_APP_SLUG?.trim() || null,
    apiBaseUrl: (
      process.env.GITHUB_API_BASE_URL?.trim() || "https://api.github.com"
    ).replace(/\/+$/, ""),
  };
}

function getStateSecret(): string {
  const secret =
    process.env.GITHUB_APP_STATE_SECRET?.trim() ||
    process.env.BETTER_AUTH_SECRET?.trim();

  if (!secret) {
    throw new Error(
      "BETTER_AUTH_SECRET or GITHUB_APP_STATE_SECRET is not set",
    );
  }

  return secret;
}

export function createGithubInstallState(
  userId: string,
  now = Date.now(),
): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      exp: now + INSTALL_STATE_TTL_MS,
      jti: randomUUID(),
    }),
  ).toString("base64url");
  const signature = createHmac("sha256", getStateSecret())
    .update(payload)
    .digest("base64url");

  return `${payload}.${signature}`;
}

export function verifyGithubInstallState(state: string): {
  userId: string;
} {
  const parts = state.split(".");

  if (parts.length !== 2) {
    throw new Error("Invalid GitHub install state");
  }

  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) {
    throw new Error("Invalid GitHub install state");
  }

  const expected = createHmac("sha256", getStateSecret())
    .update(encodedPayload)
    .digest("base64url");
  const providedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);

  if (
    providedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(providedBuffer, expectedBuffer)
  ) {
    throw new Error("Invalid GitHub install state signature");
  }

  let payload: unknown;

  try {
    payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8"),
    );
  } catch {
    throw new Error("Invalid GitHub install state payload");
  }

  if (!payload || typeof payload !== "object") {
    throw new Error("Invalid GitHub install state payload");
  }

  const data = payload as { sub?: unknown; exp?: unknown };

  if (typeof data.sub !== "string" || data.sub.length === 0) {
    throw new Error("Invalid GitHub install state user");
  }

  if (typeof data.exp !== "number" || data.exp <= Date.now()) {
    throw new Error("GitHub install state expired");
  }

  return { userId: data.sub };
}

export function createGithubAppJwt(
  config: Pick<GithubAppConfig, "appId" | "privateKey">,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  const header = Buffer.from(
    JSON.stringify({ alg: "RS256", typ: "JWT" }),
  ).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      iat: nowSeconds - 60,
      exp: nowSeconds - 60 + APP_JWT_TTL_SECONDS,
      iss: config.appId,
    }),
  ).toString("base64url");
  const signingInput = `${header}.${payload}`;
  const signer = createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(config.privateKey).toString("base64url");

  return `${signingInput}.${signature}`;
}

function githubHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "onedev-api",
  };
}

async function githubApiJson(
  url: string,
  headers: Record<string, string>,
  init: RequestInit = {},
): Promise<unknown> {
  const response = await fetch(url, {
    ...init,
    headers,
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();

  if (!response.ok) {
    throw new Error(
      `GitHub API request failed (${response.status}): ${text.slice(0, 300)}`,
    );
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error("GitHub API returned invalid JSON");
  }
}

async function githubAppGet(path: string, config: GithubAppConfig) {
  return githubApiJson(
    `${config.apiBaseUrl}${path}`,
    githubHeaders(createGithubAppJwt(config)),
  );
}

async function fetchGithubInstallationToken(
  installationId: string,
  config: GithubAppConfig,
): Promise<string> {
  const data = (await githubApiJson(
    `${config.apiBaseUrl}/app/installations/${encodeURIComponent(
      installationId,
    )}/access_tokens`,
    githubHeaders(createGithubAppJwt(config)),
    { method: "POST" },
  )) as { token?: unknown };

  if (typeof data?.token !== "string" || data.token.length === 0) {
    throw new Error("GitHub installation token response did not include a token");
  }

  return data.token;
}

export function parseGithubRepositoryUrl(repositoryUrl: string): {
  owner: string;
  repo: string;
} {
  let url: URL;

  try {
    url = new URL(repositoryUrl);
  } catch {
    throw new Error("Invalid GitHub repository URL");
  }

  if (url.hostname.toLowerCase() !== "github.com") {
    throw new Error(`Unsupported GitHub repository host: ${url.hostname}`);
  }

  const segments = url.pathname
    .replace(/^\/+|\/+$/g, "")
    .split("/")
    .filter(Boolean);

  if (segments.length < 2) {
    throw new Error("Invalid GitHub repository URL");
  }

  const owner = decodeURIComponent(segments[0]!);
  const repo = decodeURIComponent(segments[1]!).replace(/\.git$/i, "");

  if (!owner || !repo) {
    throw new Error("Invalid GitHub repository URL");
  }

  return { owner, repo };
}

export async function fetchRepositoryDefaultBranchHeadSha(options: {
  installationId: string;
  repositoryUrl: string;
  branch: string;
}): Promise<string> {
  const config = getGithubAppConfig();
  const token = await fetchGithubInstallationToken(
    options.installationId,
    config,
  );
  const { owner, repo } = parseGithubRepositoryUrl(options.repositoryUrl);
  const query = new URLSearchParams({
    sha: options.branch,
    per_page: "1",
  });
  const data = (await githubApiJson(
    `${config.apiBaseUrl}/repos/${encodeURIComponent(
      owner,
    )}/${encodeURIComponent(repo)}/commits?${query.toString()}`,
    githubHeaders(token),
  )) as Array<{ sha?: unknown }>;

  const commitSha = Array.isArray(data) ? data[0]?.sha : undefined;

  if (
    typeof commitSha !== "string" ||
    !/^[0-9a-f]{7,64}$/i.test(commitSha)
  ) {
    throw new Error(
      "GitHub commits response did not include a valid commit SHA",
    );
  }

  return commitSha;
}

async function fetchGithubAppSlug(config: GithubAppConfig): Promise<string> {
  const data = (await githubAppGet("/app", config)) as { slug?: unknown };

  if (typeof data?.slug !== "string" || !data.slug) {
    throw new Error("GitHub App response did not include a slug");
  }

  return data.slug;
}

export async function createGithubInstallUrl(userId: string): Promise<string> {
  const config = getGithubAppConfig();
  const slug = config.slug ?? (await fetchGithubAppSlug(config));
  const state = createGithubInstallState(userId);

  return `https://github.com/apps/${encodeURIComponent(
    slug,
  )}/installations/new?state=${encodeURIComponent(state)}`;
}

export async function fetchGithubInstallation(
  installationId: string,
): Promise<GithubInstallationDetails> {
  const config = getGithubAppConfig();
  const data = (await githubAppGet(
    `/app/installations/${encodeURIComponent(installationId)}`,
    config,
  )) as {
    id?: unknown;
    account?: { login?: unknown; type?: unknown };
  };

  const id =
    typeof data?.id === "string"
      ? data.id
      : typeof data?.id === "number"
        ? String(data.id)
        : null;
  const login = data?.account?.login;
  const rawType = data?.account?.type;

  if (!id || typeof login !== "string" || !login || typeof rawType !== "string") {
    throw new Error("GitHub installation response was missing required fields");
  }

  let accountType: "USER" | "ORGANIZATION";

  switch (rawType.toLowerCase()) {
    case "organization":
    case "org":
      accountType = "ORGANIZATION";
      break;
    case "user":
      accountType = "USER";
      break;
    default:
      throw new Error(`Unsupported GitHub account type: ${rawType}`);
  }

  return {
    installationId: id,
    accountLogin: login,
    accountType,
  };
}
