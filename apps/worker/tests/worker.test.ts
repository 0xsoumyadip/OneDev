import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";
import { generateKeyPairSync } from "node:crypto";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { JOB_NAMES } from "validation";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const INSTALLATION_DB_ID = "22222222-2222-4222-8222-222222222222";
const REPOSITORY_ID = "33333333-3333-4333-8333-333333333333";
const ANALYSIS_ID = "44444444-4444-4444-8444-444444444444";
const REVIEW_ID = "55555555-5555-4555-8555-555555555555";
const FINDING_ID_1 = "66666666-6666-4666-8666-666666666666";
const FINDING_ID_2 = "77777777-7777-4777-8777-777777777777";
const COMMIT_SHA = "abcdef1234567890";
const BASE_SHA = "1234567abcdef";
const PR_HEAD_SHA = "fedcba0987654321";
const INSTALLATION_ID = "123";

const prismaMock = {
  githubInstallation: {
    findUnique: mock(),
    update: mock(),
  },
  repository: {
    findUnique: mock(),
    upsert: mock(),
  },
  repositoryAnalysis: {
    findUnique: mock(),
    findFirst: mock(),
    update: mock(),
  },
  pullRequestReview: {
    findUnique: mock(),
    update: mock(),
  },
  reviewFinding: {
    deleteMany: mock(),
    createMany: mock(),
    update: mock(),
  },
  $transaction: mock(),
};

const workMock = mock(async (..._args: unknown[]) => "worker-id");

mock.module("database", () => ({
  default: prismaMock,
}));

mock.module("queue", () => ({
  work: workMock,
}));

const {
  buildRepositoryIndex,
  readCachedRepositoryIndex,
  writeRepositoryIndex,
} = await import("../src/services/indexer");
const { collectDiffLines, isLineInDiff } = await import("../src/utils/diff");
const {
  buildAnalysisPrompt,
  ANALYSIS_PROMPT_VERSION,
} = await import("../src/prompts/analyze-repository");
const { buildReviewPrompt } = await import(
  "../src/prompts/review-pull-request"
);
const { formatFindingComment } = await import("../src/utils/findings");
const { truncateText } = await import("../src/utils/text");
const { clearGitHubTokenCache } = await import("../src/services/github");
const { syncInstallation } = await import(
  "../src/handlers/sync-installation"
);
const { indexRepository } = await import(
  "../src/handlers/index-repository"
);
const { analyzeRepository } = await import(
  "../src/handlers/analyze-repository"
);
const { reviewPullRequest } = await import(
  "../src/handlers/review-pull-request"
);
const { postGithubReview } = await import(
  "../src/handlers/post-github-review"
);
const { registerWorkers } = await import("../src/worker");

const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

const originalEnv = { ...process.env };
const originalFetch = globalThis.fetch;
let fetchHandler: (url: URL, init: RequestInit) => Promise<Response>;
let fetchMock: ReturnType<typeof mock>;
let cacheRoot: string;
let fixtureRoot: string;
let consoleLogSpy: ReturnType<typeof spyOn>;
let consoleErrorSpy: ReturnType<typeof spyOn>;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function tokenResponse(): Response {
  return jsonResponse({
    token: "ghs_test_token",
    expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  });
}

function installRoutes(
  handler: (url: URL, init: RequestInit) => Response | Promise<Response>,
): void {
  fetchHandler = async (url, init) => {
    if (
      url.origin === "https://github.test" &&
      url.pathname === `/app/installations/${INSTALLATION_ID}/access_tokens` &&
      init.method === "POST"
    ) {
      return tokenResponse();
    }

    return handler(url, init);
  };
}

function sarResponse(content: unknown): Response {
  return jsonResponse({
    model: "sarvam-105b",
    choices: [
      {
        finish_reason: "stop",
        message: {
          content:
            typeof content === "string" ? content : JSON.stringify(content),
        },
      },
    ],
    usage: { prompt_tokens: 123, completion_tokens: 45 },
  });
}

function requestBody(init: RequestInit): unknown {
  return JSON.parse(String(init.body ?? "null"));
}

function analysisOutput(overrides: Record<string, unknown> = {}) {
  return {
    summary: "The repository has a clear service layer and thin HTTP layer.",
    score: 82,
    architectureJson: {
      components: ["api", "worker"],
      dataFlow: ["api -> queue -> worker"],
    },
    findings: [
      {
        severity: "HIGH",
        category: "security",
        title: "Missing authorization check",
        description: "Handler does not verify ownership.",
        suggestion: "Add an ownership check before mutation.",
        filePath: "src/index.ts",
        startLine: 2,
        endLine: 2,
        codeSnippet: null,
      },
    ],
    ...overrides,
  };
}

function reviewOutput(overrides: Record<string, unknown> = {}) {
  return {
    summary: "Adds input validation and updates the route handler.",
    score: 76,
    recommendation: "REQUEST_CHANGES",
    findings: [
      {
        severity: "HIGH",
        category: "bug",
        title: "Unvalidated body reaches service",
        description: "The new line passes raw input to the service.",
        suggestion: "Validate the body with Zod before calling the service.",
        filePath: "src/app.ts",
        startLine: 2,
        endLine: 2,
        codeSnippet: null,
      },
      {
        severity: "LOW",
        category: "docs",
        title: "Update README",
        description: "Document the new endpoint.",
        suggestion: null,
        filePath: "README.md",
        startLine: 10,
        endLine: 10,
        codeSnippet: null,
      },
    ],
    ...overrides,
  };
}

function resetPrismaMocks(): void {
  for (const value of Object.values(prismaMock)) {
    if (typeof value === "function" && "mockReset" in value) {
      (value as ReturnType<typeof mock>).mockReset();
    } else if (value && typeof value === "object") {
      for (const fn of Object.values(value)) {
        if (typeof fn === "function" && "mockReset" in fn) {
          (fn as ReturnType<typeof mock>).mockReset();
        }
      }
    }
  }

  prismaMock.$transaction.mockImplementation(async (callback: unknown) => {
    if (typeof callback === "function") {
      return await callback(prismaMock);
    }

    return [];
  });
}

async function writeCache(
  repositoryId: string,
  commitSha: string,
): Promise<void> {
  await writeRepositoryIndex({
    version: 1,
    repositoryId,
    commitSha,
    generatedAt: new Date().toISOString(),
    fileCount: 2,
    languages: { TypeScript: 2 },
    files: ["package.json", "src/index.ts"],
    manifests: [{ path: "package.json", content: '{"name":"fixture"}' }],
    excerpts: [
      {
        path: "src/index.ts",
        language: "TypeScript",
        content: "export function main() { return 1; }",
      },
    ],
  });
}

beforeAll(async () => {
  cacheRoot = await mkdtemp(join(tmpdir(), "onedev-worker-test-cache-"));
  fixtureRoot = await mkdtemp(join(tmpdir(), "onedev-worker-test-repo-"));

  process.env.GITHUB_APP_ID = "42";
  process.env.GITHUB_APP_PRIVATE_KEY = privateKey;
  process.env.GITHUB_API_BASE_URL = "https://github.test";
  process.env.SARVAM_API_KEY = "test-sarvam-key";
  process.env.SARVAM_BASE_URL = "https://sarvam.test/v2";
  process.env.SARVAM_MODEL = "sarvam-105b";
  process.env.SARVAM_MAX_RETRIES = "0";
  process.env.SARVAM_RETRY_BASE_MS = "1";
  process.env.SARVAM_MAX_INPUT_CHARS = "60000";
  process.env.SARVAM_MAX_DIFF_CHARS = "20000";
  process.env.WORKER_CACHE_DIR = cacheRoot;
  process.env.WORKER_POLL_INTERVAL_SECONDS = "3";

  fetchMock = mock(async (input: unknown, init?: RequestInit) => {
    const rawUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : (input as Request).url;
    const url = new URL(rawUrl);

    return fetchHandler(url, init ?? {});
  });
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  consoleLogSpy = spyOn(console, "log").mockImplementation(() => {});
  consoleErrorSpy = spyOn(console, "error").mockImplementation(() => {});

  await mkdir(join(fixtureRoot, "src"), { recursive: true });
  await mkdir(join(fixtureRoot, "node_modules"), { recursive: true });
  await writeFile(join(fixtureRoot, "package.json"), '{"name":"fixture"}');
  await writeFile(
    join(fixtureRoot, "src", "index.ts"),
    "export const value = 1;\n",
  );
  await writeFile(
    join(fixtureRoot, "node_modules", "ignored.js"),
    "ignored()\n",
  );
});

beforeEach(async () => {
  resetPrismaMocks();
  fetchMock.mockClear();
  fetchHandler = async (url, init) => {
    throw new Error(`Unexpected fetch ${init.method ?? "GET"} ${url.href}`);
  };
  clearGitHubTokenCache();

  await rm(cacheRoot, { recursive: true, force: true });
  await mkdir(cacheRoot, { recursive: true });
});

afterAll(async () => {
  consoleLogSpy.mockRestore();
  consoleErrorSpy.mockRestore();
  globalThis.fetch = originalFetch;
  await rm(cacheRoot, { recursive: true, force: true });
  await rm(fixtureRoot, { recursive: true, force: true });

  for (const key of Object.keys(process.env)) {
    if (!(key in originalEnv)) {
      delete process.env[key];
    }
  }

  Object.assign(process.env, originalEnv);
});

describe("pure worker utilities", () => {
  it("truncates text with a clear marker", () => {
    expect(truncateText("hello", 10)).toBe("hello");
    expect(truncateText("hello world", 8)).toBe("hello wo");

    const truncated = truncateText("a".repeat(100), 20);
    expect(truncated.length).toBeLessThanOrEqual(20);
    expect(truncated.endsWith("...[truncated]")).toBe(true);
  });

  it("builds a repository index and caches it", async () => {
    await writeFile(
      join(fixtureRoot, "README.md"),
      "# Fixture\n\nSome docs.\n",
    );

    const index = await buildRepositoryIndex({
      repositoryId: REPOSITORY_ID,
      commitSha: COMMIT_SHA,
      workdir: fixtureRoot,
    });

    expect(index.fileCount).toBe(3);
    expect(index.files).toContain("src/index.ts");
    expect(index.files).not.toContain("node_modules/ignored.js");
    expect(index.languages.TypeScript).toBe(1);
    expect(index.manifests.some((m) => m.path === "package.json")).toBe(true);
    expect(index.excerpts.some((e) => e.path === "src/index.ts")).toBe(true);

    await writeRepositoryIndex(index);
    const cached = await readCachedRepositoryIndex(
      REPOSITORY_ID,
      COMMIT_SHA,
    );

    expect(cached?.commitSha).toBe(COMMIT_SHA);
    expect(cached?.files).toEqual(index.files);
  });

  it("parses unified diff new-file line numbers", () => {
    const diff = [
      "diff --git a/src/app.ts b/src/app.ts",
      "--- a/src/app.ts",
      "+++ b/src/app.ts",
      "@@ -1,2 +1,3 @@",
      " context one",
      "+added line",
      " context two",
      "diff --git a/README.md b/README.md",
      "--- a/README.md",
      "+++ b/README.md",
      "@@ -10,1 +10,1 @@",
      "-old",
      "+new",
    ].join("\n");

    const parsed = collectDiffLines(diff);

    expect(isLineInDiff(parsed, "src/app.ts", 1)).toBe(true);
    expect(isLineInDiff(parsed, "src/app.ts", 2)).toBe(true);
    expect(isLineInDiff(parsed, "src/app.ts", 3)).toBe(true);
    expect(isLineInDiff(parsed, "src/app.ts", 4)).toBe(false);
    expect(isLineInDiff(parsed, "README.md", 10)).toBe(true);
    expect(isLineInDiff(parsed, "missing.ts", 1)).toBe(false);
  });

  it("formats finding comments with severity, description and suggestion", () => {
    const comment = formatFindingComment({
      severity: "HIGH",
      category: "bug",
      title: "Null dereference",
      description: "Value may be null.",
      suggestion: "Guard with a null check.",
    });

    expect(comment).toContain("HIGH · bug");
    expect(comment).toContain("Null dereference");
    expect(comment).toContain("Guard with a null check.");
  });

  it("builds analysis and review prompts within budget", () => {
    const index = {
      version: 1 as const,
      repositoryId: REPOSITORY_ID,
      commitSha: COMMIT_SHA,
      generatedAt: new Date().toISOString(),
      fileCount: 1,
      languages: { TypeScript: 1 },
      files: ["src/index.ts"],
      manifests: [{ path: "package.json", content: '{"name":"fixture"}' }],
      excerpts: [
        { path: "src/index.ts", language: "TypeScript", content: "x".repeat(500) },
      ],
    };

    const analysisPrompt = buildAnalysisPrompt({
      repository: {
        name: "repo",
        url: "https://github.com/owner/repo",
        defaultBranch: "main",
        language: "TypeScript",
      },
      index,
      maxInputChars: 1200,
    });

    expect(analysisPrompt.system).toContain("Return ONLY one valid JSON");
    expect(analysisPrompt.prompt.length).toBeLessThanOrEqual(1200);
    expect(analysisPrompt.prompt).toContain("src/index.ts");
    expect(analysisPrompt.prompt).toContain("List concrete findings");

    const customAnalysisPrompt = buildAnalysisPrompt({
      repository: {
        name: "repo",
        url: "https://github.com/owner/repo",
        defaultBranch: "main",
        language: "TypeScript",
      },
      index,
      maxInputChars: 1200,
      userPrompt: "Focus only on authentication security.",
    });

    expect(customAnalysisPrompt.system).toContain("primary objective");
    expect(customAnalysisPrompt.system).toContain("summary");
    expect(customAnalysisPrompt.prompt).toContain(
      "Focus only on authentication security.",
    );
    expect(customAnalysisPrompt.prompt).toContain(
      "Answer the Task directly in the `summary` field",
    );
    expect(customAnalysisPrompt.prompt).not.toContain(
      "List concrete findings",
    );

    const reviewPrompt = buildReviewPrompt({
      pullRequest: {
        number: 7,
        title: "Add validation",
        description: "Validates the request body.",
        sourceBranch: "feature/validation",
        baseSha: BASE_SHA,
        headSha: PR_HEAD_SHA,
        state: "OPEN",
        url: "https://github.com/owner/repo/pull/7",
      },
      repository: {
        name: "repo",
        url: "https://github.com/owner/repo",
        defaultBranch: "main",
        language: "TypeScript",
      },
      diff: "+const x = 1;",
      index,
      analysis: {
        summary: "Layered app",
        score: 80,
        architectureJson: { components: ["api"] },
      },
      maxInputChars: 1600,
      maxDiffChars: 500,
    });

    expect(reviewPrompt.prompt.length).toBeLessThanOrEqual(1600);
    expect(reviewPrompt.prompt).toContain("Add validation");
    expect(reviewPrompt.prompt).toContain("+const x = 1;");
    expect(reviewPrompt.prompt).toContain("List concrete findings");

    const customReviewPrompt = buildReviewPrompt({
      pullRequest: {
        number: 7,
        title: "Add validation",
        description: null,
        sourceBranch: "feature/validation",
        baseSha: BASE_SHA,
        headSha: PR_HEAD_SHA,
        state: "OPEN",
        url: "https://github.com/owner/repo/pull/7",
      },
      repository: {
        name: "repo",
        url: "https://github.com/owner/repo",
        defaultBranch: "main",
        language: "TypeScript",
      },
      diff: "+const x = 1;",
      index,
      analysis: null,
      maxInputChars: 1600,
      maxDiffChars: 500,
      userPrompt: "Focus on missing input validation.",
    });

    expect(customReviewPrompt.system).toContain("primary objective");
    expect(customReviewPrompt.system).toContain("summary");
    expect(customReviewPrompt.prompt).toContain(
      "Focus on missing input validation.",
    );
    expect(customReviewPrompt.prompt).toContain(
      "Answer the Task directly in the `summary` field",
    );
    expect(customReviewPrompt.prompt).not.toContain(
      "List concrete findings",
    );
  });
});

describe("syncInstallation", () => {
  it("fetches repositories and upserts them for the installation", async () => {
    prismaMock.githubInstallation.findUnique.mockResolvedValue({
      id: INSTALLATION_DB_ID,
      userId: USER_ID,
      installationId: INSTALLATION_ID,
    });
    prismaMock.repository.upsert.mockResolvedValue({});
    prismaMock.githubInstallation.update.mockResolvedValue({});

    installRoutes((url, init) => {
      if (
        url.pathname === "/installation/repositories" &&
        init.method === "GET"
      ) {
        return jsonResponse({
          total_count: 2,
          repositories: [
            {
              id: 1,
              name: "public-repo",
              full_name: "owner/public-repo",
              private: false,
              html_url: "https://github.com/owner/public-repo",
              description: "Public repo",
              default_branch: "main",
              language: "TypeScript",
            },
            {
              id: 2,
              name: "private-repo",
              full_name: "owner/private-repo",
              private: true,
              html_url: "https://github.com/owner/private-repo",
              description: null,
              default_branch: "develop",
              language: null,
            },
          ],
        });
      }

      throw new Error(`Unexpected ${init.method} ${url.href}`);
    });

    await syncInstallation({ githubInstallationId: INSTALLATION_DB_ID });

    expect(prismaMock.repository.upsert).toHaveBeenCalledTimes(2);

    const firstCall = prismaMock.repository.upsert.mock.calls[0]?.[0];
    expect(firstCall.where.githubInstallationId_name).toEqual({
      githubInstallationId: INSTALLATION_DB_ID,
      name: "public-repo",
    });
    expect(firstCall.create.visibility).toBe("PUBLIC");
    expect(firstCall.create.language).toBe("TypeScript");
    expect(firstCall.create.lastSyncedAt).toBeInstanceOf(Date);

    const secondCall = prismaMock.repository.upsert.mock.calls[1]?.[0];
    expect(secondCall.create.visibility).toBe("PRIVATE");
    expect(secondCall.create.defaultBranch).toBe("develop");

    expect(prismaMock.githubInstallation.update).toHaveBeenCalledWith({
      where: { id: INSTALLATION_DB_ID },
      data: { updatedAt: expect.any(Date) },
    });
  });

  it("throws when the installation no longer exists", async () => {
    prismaMock.githubInstallation.findUnique.mockResolvedValue(null);

    await expect(
      syncInstallation({ githubInstallationId: INSTALLATION_DB_ID }),
    ).rejects.toThrow("not found");
  });
});

describe("indexRepository", () => {
  it("loads repository metadata and uses the cached index for the commit", async () => {
    await writeCache(REPOSITORY_ID, COMMIT_SHA);
    prismaMock.repository.findUnique.mockResolvedValue({
      id: REPOSITORY_ID,
      url: "https://github.com/owner/repo",
      defaultBranch: "main",
      githubInstallation: { installationId: INSTALLATION_ID },
    });

    installRoutes((url, init) => {
      throw new Error(`Unexpected ${init.method} ${url.href}`);
    });

    await indexRepository({
      repositoryId: REPOSITORY_ID,
      commitSha: COMMIT_SHA,
    });

    expect(prismaMock.repository.findUnique).toHaveBeenCalledWith({
      where: { id: REPOSITORY_ID },
      include: { githubInstallation: true },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("throws when the repository does not exist", async () => {
    prismaMock.repository.findUnique.mockResolvedValue(null);

    await expect(
      indexRepository({ repositoryId: REPOSITORY_ID }),
    ).rejects.toThrow("not found");
  });
});

describe("analyzeRepository", () => {
  const analysisRecord = {
    id: ANALYSIS_ID,
    status: "QUEUED",
    commitSha: COMMIT_SHA,
    prompt: "Focus on authorization checks",
    repository: {
      id: REPOSITORY_ID,
      name: "repo",
      url: "https://github.com/owner/repo",
      defaultBranch: "main",
      language: "TypeScript",
      githubInstallation: { installationId: INSTALLATION_ID },
    },
  };

  it("runs the LLM, replaces findings and completes the analysis", async () => {
    await writeCache(REPOSITORY_ID, COMMIT_SHA);
    prismaMock.repositoryAnalysis.findUnique.mockResolvedValue(analysisRecord);
    prismaMock.repositoryAnalysis.update.mockResolvedValue({});
    prismaMock.reviewFinding.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.reviewFinding.createMany.mockResolvedValue({ count: 1 });

    let llmRequestBody: any;

    installRoutes((url, init) => {
      if (
        url.origin === "https://sarvam.test" &&
        url.pathname === "/v2/chat/completions" &&
        init.method === "POST"
      ) {
        llmRequestBody = requestBody(init);
        return sarResponse(analysisOutput());
      }

      throw new Error(`Unexpected ${init.method} ${url.href}`);
    });

    await analyzeRepository({ repositoryAnalysisId: ANALYSIS_ID });

    expect(prismaMock.repositoryAnalysis.update).toHaveBeenNthCalledWith(1, {
      where: { id: ANALYSIS_ID },
      data: {
        status: "RUNNING",
        startedAt: expect.any(Date),
        completedAt: null,
      },
    });
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(prismaMock.reviewFinding.deleteMany).toHaveBeenCalledWith({
      where: { repoAnalysisId: ANALYSIS_ID },
    });

    const createManyArg = prismaMock.reviewFinding.createMany.mock.calls[0]?.[0];
    expect(createManyArg.data).toHaveLength(1);
    expect(createManyArg.data[0]).toMatchObject({
      repoAnalysisId: ANALYSIS_ID,
      severity: "HIGH",
      category: "security",
      filePath: "src/index.ts",
      startLine: 2,
      endLine: 2,
    });

    const completedUpdate = prismaMock.repositoryAnalysis.update.mock.calls[1]?.[0];
    expect(completedUpdate.data).toMatchObject({
      status: "COMPLETED",
      summary: analysisOutput().summary,
      score: 82,
      architectureJson: analysisOutput().architectureJson,
      model: "sarvam-105b",
      promptVersion: ANALYSIS_PROMPT_VERSION,
      inputTokens: 123,
      outputTokens: 45,
      durationMs: expect.any(Number),
      completedAt: expect.any(Date),
    });
    expect(llmRequestBody.model).toBe("sarvam-105b");
    expect(llmRequestBody.response_format.type).toBe("json_schema");
    expect(llmRequestBody.messages[1].content).toContain(
      "Focus on authorization checks",
    );
  });

  it("retries with a concise instruction when Sarvam truncates the response", async () => {
    await writeCache(REPOSITORY_ID, COMMIT_SHA);
    prismaMock.repositoryAnalysis.findUnique.mockResolvedValue(analysisRecord);
    prismaMock.repositoryAnalysis.update.mockResolvedValue({});
    prismaMock.reviewFinding.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.reviewFinding.createMany.mockResolvedValue({ count: 0 });

    const previousMaxRetries = process.env.SARVAM_MAX_RETRIES;
    process.env.SARVAM_MAX_RETRIES = "1";

    const llmBodies: any[] = [];
    installRoutes((url, init) => {
      if (
        url.origin === "https://sarvam.test" &&
        url.pathname === "/v2/chat/completions" &&
        init.method === "POST"
      ) {
        llmBodies.push(requestBody(init));
        if (llmBodies.length === 1) {
          return jsonResponse({
            model: "sarvam-105b",
            choices: [
              {
                finish_reason: "length",
                message: { content: '{"summary":"partial' },
              },
            ],
            usage: { prompt_tokens: 123, completion_tokens: 8192 },
          });
        }
        return sarResponse(analysisOutput());
      }

      throw new Error(`Unexpected ${init.method} ${url.href}`);
    });

    try {
      await analyzeRepository({ repositoryAnalysisId: ANALYSIS_ID });
    } finally {
      process.env.SARVAM_MAX_RETRIES = previousMaxRetries;
    }

    expect(llmBodies).toHaveLength(2);
    expect(llmBodies[1].messages[0].content).toContain(
      "shorter, complete JSON object",
    );
    const completedUpdate =
      prismaMock.repositoryAnalysis.update.mock.calls.at(-1)?.[0];
    expect(completedUpdate.data).toMatchObject({
      status: "COMPLETED",
      summary: analysisOutput().summary,
    });
  });

  it("skips an analysis that is already completed", async () => {
    prismaMock.repositoryAnalysis.findUnique.mockResolvedValue({
      ...analysisRecord,
      status: "COMPLETED",
    });

    await analyzeRepository({ repositoryAnalysisId: ANALYSIS_ID });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(prismaMock.repositoryAnalysis.update).not.toHaveBeenCalled();
  });

  it("marks the analysis failed and rethrows on LLM failure", async () => {
    await writeCache(REPOSITORY_ID, COMMIT_SHA);
    prismaMock.repositoryAnalysis.findUnique.mockResolvedValue(analysisRecord);
    prismaMock.repositoryAnalysis.update.mockResolvedValue({});

    installRoutes((url, init) => {
      if (url.origin === "https://sarvam.test") {
        return jsonResponse({ error: { message: "upstream down" } }, 500);
      }

      throw new Error(`Unexpected ${init.method} ${url.href}`);
    });

    await expect(
      analyzeRepository({ repositoryAnalysisId: ANALYSIS_ID }),
    ).rejects.toThrow("upstream down");

    const failedUpdate =
      prismaMock.repositoryAnalysis.update.mock.calls.at(-1)?.[0];
    expect(failedUpdate).toEqual({
      where: { id: ANALYSIS_ID },
      data: {
        status: "FAILED",
        completedAt: expect.any(Date),
      },
    });
  });

  it("throws when the analysis does not exist", async () => {
    prismaMock.repositoryAnalysis.findUnique.mockResolvedValue(null);

    await expect(
      analyzeRepository({ repositoryAnalysisId: ANALYSIS_ID }),
    ).rejects.toThrow("not found");
  });
});

describe("reviewPullRequest", () => {
  const prNumber = 7;
  const reviewRecord = {
    id: REVIEW_ID,
    status: "QUEUED",
    headSha: PR_HEAD_SHA,
    prompt: "Focus on request validation",
    pullRequest: {
      id: "88888888-8888-4888-8888-888888888888",
      repoId: REPOSITORY_ID,
      number: prNumber,
      title: "Add validation",
      description: "Validates input",
      sourceBranch: "feature/validation",
      baseSha: BASE_SHA,
      headSha: PR_HEAD_SHA,
      state: "OPEN",
      url: "https://github.com/owner/repo/pull/7",
      repository: {
        id: REPOSITORY_ID,
        name: "repo",
        url: "https://github.com/owner/repo",
        defaultBranch: "main",
        language: "TypeScript",
        githubInstallation: { installationId: INSTALLATION_ID },
      },
    },
  };

  it("loads diff and analysis context, calls the LLM, and stores the review", async () => {
    await writeCache(REPOSITORY_ID, PR_HEAD_SHA);
    prismaMock.pullRequestReview.findUnique.mockResolvedValue(reviewRecord);
    prismaMock.pullRequestReview.update.mockResolvedValue({});
    prismaMock.repositoryAnalysis.findFirst.mockResolvedValue({
      summary: "Layered app",
      score: 80,
      architectureJson: { components: ["api"] },
    });
    prismaMock.reviewFinding.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.reviewFinding.createMany.mockResolvedValue({ count: 2 });

    const diff = [
      "diff --git a/src/app.ts b/src/app.ts",
      "--- a/src/app.ts",
      "+++ b/src/app.ts",
      "@@ -1,2 +1,3 @@",
      " context",
      "+const x = req.body;",
      " context2",
    ].join("\n");

    let llmPrompt = "";

    installRoutes((url, init) => {
      if (
        url.origin === "https://github.test" &&
        url.pathname ===
          `/repos/owner/repo/compare/${BASE_SHA}...${PR_HEAD_SHA}`
      ) {
        return new Response(diff, { status: 200 });
      }

      if (
        url.origin === "https://sarvam.test" &&
        url.pathname === "/v2/chat/completions"
      ) {
        const body = requestBody(init) as {
          messages: Array<{ content: string }>;
        };
        llmPrompt = body.messages.map((message) => message.content).join("\n");
        return sarResponse(reviewOutput());
      }

      throw new Error(`Unexpected ${init.method} ${url.href}`);
    });

    await reviewPullRequest({ pullRequestReviewId: REVIEW_ID });

    expect(prismaMock.pullRequestReview.update).toHaveBeenNthCalledWith(1, {
      where: { id: REVIEW_ID },
      data: {
        status: "RUNNING",
        startedAt: expect.any(Date),
        completedAt: null,
      },
    });
    expect(prismaMock.repositoryAnalysis.findFirst).toHaveBeenCalledWith({
      where: { repoId: REPOSITORY_ID, status: "COMPLETED" },
      orderBy: { completedAt: "desc" },
      select: { summary: true, score: true, architectureJson: true },
    });
    expect(llmPrompt).toContain("+const x = req.body;");
    expect(llmPrompt).toContain("Layered app");
    expect(llmPrompt).toContain("Focus on request validation");

    expect(prismaMock.reviewFinding.deleteMany).toHaveBeenCalledWith({
      where: { pullRequestReviewId: REVIEW_ID },
    });

    const createManyArg = prismaMock.reviewFinding.createMany.mock.calls[0]?.[0];
    expect(createManyArg.data).toHaveLength(2);
    expect(createManyArg.data[0]).toMatchObject({
      pullRequestReviewId: REVIEW_ID,
      filePath: "src/app.ts",
      severity: "HIGH",
    });

    const completedUpdate = prismaMock.pullRequestReview.update.mock.calls[1]?.[0];
    expect(completedUpdate.data).toMatchObject({
      status: "COMPLETED",
      summary: reviewOutput().summary,
      score: 76,
      recommendation: "REQUEST_CHANGES",
      completedAt: expect.any(Date),
    });
  });

  it("skips completed or cancelled reviews", async () => {
    prismaMock.pullRequestReview.findUnique.mockResolvedValue({
      ...reviewRecord,
      status: "COMPLETED",
    });

    await reviewPullRequest({ pullRequestReviewId: REVIEW_ID });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(prismaMock.pullRequestReview.update).not.toHaveBeenCalled();
  });

  it("marks the review failed and rethrows on failure", async () => {
    await writeCache(REPOSITORY_ID, PR_HEAD_SHA);
    prismaMock.pullRequestReview.findUnique.mockResolvedValue(reviewRecord);
    prismaMock.pullRequestReview.update.mockResolvedValue({});
    prismaMock.repositoryAnalysis.findFirst.mockResolvedValue(null);

    installRoutes((url, init) => {
      if (url.pathname.includes("/compare/")) {
        return jsonResponse({ message: "compare failed" }, 500);
      }

      throw new Error(`Unexpected ${init.method} ${url.href}`);
    });

    await expect(
      reviewPullRequest({ pullRequestReviewId: REVIEW_ID }),
    ).rejects.toThrow("compare failed");

    const failedUpdate =
      prismaMock.pullRequestReview.update.mock.calls.at(-1)?.[0];
    expect(failedUpdate).toEqual({
      where: { id: REVIEW_ID },
      data: { status: "FAILED", completedAt: expect.any(Date) },
    });
  });
});

describe("postGithubReview", () => {
  const prNumber = 7;
  const completedReview = {
    id: REVIEW_ID,
    status: "COMPLETED",
    headSha: PR_HEAD_SHA,
    summary: "Changes need fixes.",
    score: 70,
    recommendation: "REQUEST_CHANGES",
    githubReviewId: null,
    postedToGithubAt: null,
    findings: [
      {
        id: FINDING_ID_1,
        severity: "HIGH",
        category: "bug",
        title: "Unvalidated input",
        description: "Raw input reaches service.",
        suggestion: "Use Zod.",
        filePath: "src/app.ts",
        startLine: 2,
        endLine: 2,
      },
      {
        id: FINDING_ID_2,
        severity: "LOW",
        category: "docs",
        title: "Update README",
        description: "Document the endpoint.",
        suggestion: null,
        filePath: "README.md",
        startLine: 10,
        endLine: 10,
      },
    ],
    pullRequest: {
      id: "88888888-8888-4888-8888-888888888888",
      number: prNumber,
      baseSha: BASE_SHA,
      headSha: PR_HEAD_SHA,
      repository: {
        url: "https://github.com/owner/repo",
        githubInstallation: { installationId: INSTALLATION_ID },
      },
    },
  };

  const diff = [
    "diff --git a/src/app.ts b/src/app.ts",
    "--- a/src/app.ts",
    "+++ b/src/app.ts",
    "@@ -1,2 +1,3 @@",
    " context",
    "+const x = req.body;",
    " context2",
  ].join("\n");

  it("posts a review with inline and body findings and records ids", async () => {
    prismaMock.pullRequestReview.findUnique.mockResolvedValue(completedReview);
    prismaMock.pullRequestReview.update.mockResolvedValue({});
    prismaMock.reviewFinding.update.mockResolvedValue({});

    let postedBody: any;

    installRoutes((url, init) => {
      if (
        url.pathname === "/repos/owner/repo/pulls/7/reviews" &&
        init.method === "GET"
      ) {
        return jsonResponse([]);
      }

      if (
        url.pathname === `/repos/owner/repo/compare/${BASE_SHA}...${PR_HEAD_SHA}`
      ) {
        return new Response(diff, { status: 200 });
      }

      if (
        url.pathname === "/repos/owner/repo/pulls/7/reviews" &&
        init.method === "POST"
      ) {
        postedBody = requestBody(init);
        return jsonResponse({ id: 9001, body: postedBody.body });
      }

      if (
        url.pathname === "/repos/owner/repo/pulls/7/reviews/9001/comments" &&
        init.method === "GET"
      ) {
        return jsonResponse([
          { id: 555, path: "src/app.ts", line: 2, body: "inline" },
        ]);
      }

      throw new Error(`Unexpected ${init.method} ${url.href}`);
    });

    await postGithubReview({ pullRequestReviewId: REVIEW_ID });

    expect(postedBody.event).toBe("REQUEST_CHANGES");
    expect(postedBody.commit_id).toBe(PR_HEAD_SHA);
    expect(postedBody.comments).toHaveLength(1);
    expect(postedBody.comments[0]).toMatchObject({
      path: "src/app.ts",
      line: 2,
      side: "RIGHT",
    });
    expect(postedBody.body).toContain(`<!-- onedev-review:${REVIEW_ID} -->`);
    expect(postedBody.body).toContain("Update README");

    expect(prismaMock.pullRequestReview.update).toHaveBeenCalledWith({
      where: { id: REVIEW_ID },
      data: {
        githubReviewId: "9001",
        postedToGithubAt: expect.any(Date),
      },
    });
    expect(prismaMock.reviewFinding.update).toHaveBeenCalledWith({
      where: { id: FINDING_ID_1 },
      data: { githubCommentId: "555" },
    });
  });

  it("skips when the review was already posted", async () => {
    prismaMock.pullRequestReview.findUnique.mockResolvedValue({
      ...completedReview,
      githubReviewId: "8000",
      postedToGithubAt: new Date(),
    });

    await postGithubReview({ pullRequestReviewId: REVIEW_ID });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(prismaMock.pullRequestReview.update).not.toHaveBeenCalled();
  });

  it("records an existing GitHub review found via marker instead of posting again", async () => {
    prismaMock.pullRequestReview.findUnique.mockResolvedValue(completedReview);
    prismaMock.pullRequestReview.update.mockResolvedValue({});

    let postCalled = false;

    installRoutes((url, init) => {
      if (
        url.pathname === "/repos/owner/repo/pulls/7/reviews" &&
        init.method === "GET"
      ) {
        return jsonResponse([
          {
            id: 777,
            body: `existing\n<!-- onedev-review:${REVIEW_ID} -->`,
          },
        ]);
      }

      if (
        url.pathname === "/repos/owner/repo/pulls/7/reviews" &&
        init.method === "POST"
      ) {
        postCalled = true;
        return jsonResponse({ id: 9002 });
      }

      throw new Error(`Unexpected ${init.method} ${url.href}`);
    });

    await postGithubReview({ pullRequestReviewId: REVIEW_ID });

    expect(postCalled).toBe(false);
    expect(prismaMock.pullRequestReview.update).toHaveBeenCalledWith({
      where: { id: REVIEW_ID },
      data: { githubReviewId: "777", postedToGithubAt: expect.any(Date) },
    });
  });

  it("rejects posting a review that is not completed", async () => {
    prismaMock.pullRequestReview.findUnique.mockResolvedValue({
      ...completedReview,
      status: "RUNNING",
    });

    await expect(
      postGithubReview({ pullRequestReviewId: REVIEW_ID }),
    ).rejects.toThrow("only COMPLETED reviews can be posted");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("throws when the review does not exist", async () => {
    prismaMock.pullRequestReview.findUnique.mockResolvedValue(null);

    await expect(
      postGithubReview({ pullRequestReviewId: REVIEW_ID }),
    ).rejects.toThrow("not found");
  });
});

describe("registerWorkers", () => {
  it("registers all five job handlers with configured concurrency and polling", async () => {
    workMock.mockReset();
    workMock.mockImplementation(async (...args: unknown[]) => {
      const name = args[0] as string;
      return `worker-${name}`;
    });

    const ids = await registerWorkers();

    expect(workMock).toHaveBeenCalledTimes(5);
    expect(ids.sort()).toEqual(
      Object.values(JOB_NAMES)
        .map((name) => `worker-${name}`)
        .sort(),
    );

    const calls = workMock.mock.calls as unknown as Array<
      [string, (job: any) => Promise<void>, Record<string, unknown>]
    >;
    const names = calls.map((call) => call[0]).sort();
    expect(names).toEqual(Object.values(JOB_NAMES).sort());

    for (const call of calls) {
      expect(call[2].pollingIntervalSeconds).toBe(3);
      expect(call[2].localConcurrency).toBeGreaterThan(0);
    }

    const analyzeCall = calls.find(
      (call) => call[0] === JOB_NAMES.ANALYZE_REPOSITORY,
    );
    expect(typeof analyzeCall?.[1]).toBe("function");
  });

  it("job wrapper logs and rethrows handler errors", async () => {
    workMock.mockReset();
    workMock.mockImplementation(async (...args: unknown[]) => {
      const name = args[0] as string;
      const handler = args[1] as (job: unknown) => Promise<void>;

      if (name === JOB_NAMES.SYNC_INSTALLATION) {
        await handler({
          id: "job-1",
          name: JOB_NAMES.SYNC_INSTALLATION,
          retryCount: 1,
          data: { githubInstallationId: INSTALLATION_DB_ID },
        });
        return `worker-${name}`;
      }

      return `worker-${name}`;
    });

    prismaMock.githubInstallation.findUnique.mockResolvedValue(null);

    const result = await registerWorkers().catch((error: unknown) => error);

    expect(result).toBeInstanceOf(Error);
    expect((result as Error).message).toContain("not found");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(consoleLogSpy).toHaveBeenCalled();
    expect(consoleErrorSpy).toHaveBeenCalled();
  });
});
