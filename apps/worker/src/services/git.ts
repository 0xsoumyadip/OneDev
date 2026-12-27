import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

function buildGitEnv(token: string | null): Record<string, string> {
  const env: Record<string, string> = {};

  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      env[key] = value;
    }
  }

  env.GIT_TERMINAL_PROMPT = "0";

  if (token) {
    const basicAuth = Buffer.from(`x-access-token:${token}`).toString("base64");
    env.GIT_CONFIG_COUNT = "1";
    env.GIT_CONFIG_KEY_0 = "http.https://github.com/.extraheader";
    env.GIT_CONFIG_VALUE_0 = `AUTHORIZATION: basic ${basicAuth}`;
  }

  return env;
}

function redactToken(text: string, token: string | null): string {
  if (!token) {
    return text;
  }

  return text.replaceAll(token, "***");
}

async function runGit(
  args: string[],
  cwd: string,
  token: string | null,
): Promise<string> {
  const proc = Bun.spawn(["git", ...args], {
    cwd,
    env: buildGitEnv(token),
    stdout: "pipe",
    stderr: "pipe",
  });

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);

  if (exitCode !== 0) {
    const output = redactToken(
      (stderr.trim() || stdout.trim()).slice(0, 2000),
      token,
    );

    throw new Error(`git ${args[0]} failed (exit ${exitCode}): ${output}`);
  }

  return stdout;
}

export function normalizeGitCloneUrl(repositoryUrl: string): string {
  const url = new URL(repositoryUrl);
  url.search = "";
  url.hash = "";

  if (!url.pathname.endsWith(".git")) {
    url.pathname = `${url.pathname.replace(/\/+$/, "")}.git`;
  }

  return url.toString();
}

export async function withRepositoryCheckout<T>(
  options: {
    repositoryUrl: string;
    token: string | null;
    ref: string;
  },
  callback: (workdir: string, commitSha: string) => Promise<T>,
): Promise<T> {
  const workdir = await mkdtemp(join(tmpdir(), "onedev-git-"));

  try {
    await runGit(["init", "-q"], workdir, options.token);
    await runGit(
      ["remote", "add", "origin", normalizeGitCloneUrl(options.repositoryUrl)],
      workdir,
      options.token,
    );
    await runGit(
      ["fetch", "--depth", "1", "origin", options.ref],
      workdir,
      options.token,
    );
    await runGit(["checkout", "--detach", "-q", "FETCH_HEAD"], workdir, options.token);
    const commitSha = (await runGit(["rev-parse", "HEAD"], workdir, options.token)).trim();

    return await callback(workdir, commitSha);
  } finally {
    await rm(workdir, { recursive: true, force: true });
  }
}
