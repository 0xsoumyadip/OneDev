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
import type { Server } from "node:http";
import { JOB_NAMES } from "validation";

const TEST_USER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_USER_ID = "99999999-9999-4999-8999-999999999999";
const RESOURCE_ID = "22222222-2222-4222-8222-222222222222";
const SECONDARY_ID = "33333333-3333-4333-8333-333333333333";
const SHA = "abcdef1234567890";
const SECONDARY_SHA = "1234567abcdef";

const prismaMock = {
  githubInstallation: {
    findMany: mock(),
    findFirst: mock(),
    findUnique: mock(),
    upsert: mock(),
  },
  repository: {
    findMany: mock(),
    findUnique: mock(),
  },
  repositoryAnalysis: {
    findMany: mock(),
    findUnique: mock(),
    findFirst: mock(),
    create: mock(),
    update: mock(),
  },
  pullRequest: {
    findMany: mock(),
    findFirst: mock(),
  },
  pullRequestReview: {
    findMany: mock(),
    findUnique: mock(),
    findFirst: mock(),
    create: mock(),
    update: mock(),
  },
};

const enqueueMock = mock();
const getSessionMock = mock();
const authHandlerMock = mock((req: { method?: string; url?: string }, res: any) => {
  res.statusCode = 200;
  res.setHeader("content-type", "application/json");
  res.end(
    JSON.stringify({
      handledByAuth: true,
      method: req.method,
      url: req.url,
    }),
  );
});

mock.module("database", () => ({
  default: prismaMock,
}));

mock.module("queue", () => ({
  enqueue: enqueueMock,
}));

mock.module("auth", () => ({
  auth: {
    api: {
      getSession: getSessionMock,
    },
  },
  fromNodeHeaders: (headers: Record<string, string | string[] | undefined>) =>
    headers,
  authHandler: authHandlerMock,
}));

const { createApp } = await import("../src/app");

let server: Server;
let baseUrl: string;
const consoleErrorSpy = spyOn(console, "error").mockImplementation(() => {});

const originalFetch = globalThis.fetch;
const originalGithubEnv = {
  GITHUB_APP_ID: process.env.GITHUB_APP_ID,
  GITHUB_APP_PRIVATE_KEY: process.env.GITHUB_APP_PRIVATE_KEY,
  GITHUB_APP_PRIVATE_KEY_PATH: process.env.GITHUB_APP_PRIVATE_KEY_PATH,
  GITHUB_APP_SLUG: process.env.GITHUB_APP_SLUG,
  GITHUB_API_BASE_URL: process.env.GITHUB_API_BASE_URL,
  BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
  WEB_ORIGIN: process.env.WEB_ORIGIN,
};

beforeAll(async () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  process.env.GITHUB_APP_ID = "6418517";
  process.env.GITHUB_APP_PRIVATE_KEY = privateKey.export({
    type: "pkcs8",
    format: "pem",
  });
  delete process.env.GITHUB_APP_PRIVATE_KEY_PATH;
  process.env.GITHUB_APP_SLUG = "onedev-test";
  process.env.GITHUB_API_BASE_URL = "https://api.github.com";
  process.env.BETTER_AUTH_SECRET = "test-state-secret";
  process.env.WEB_ORIGIN = "http://localhost:3000";

  const app = createApp();

  await new Promise<void>((resolve) => {
    server = app.listen(0, "127.0.0.1", () => {
      const address = server.address();

      if (address && typeof address === "object") {
        baseUrl = `http://127.0.0.1:${address.port}`;
      }

      resolve();
    });
  });
});

afterAll(async () => {
  consoleErrorSpy.mockRestore();
  globalThis.fetch = originalFetch;

  for (const [key, value] of Object.entries(originalGithubEnv)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }

  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
});

beforeEach(() => {
  Object.values(prismaMock).forEach((model) => {
    Object.values(model).forEach((mockFn) => {
      mockFn.mockReset();
    });
  });

  enqueueMock.mockReset();
  enqueueMock.mockResolvedValue("job-123");

  getSessionMock.mockReset();
  getSessionMock.mockImplementation(async (input: { headers?: Record<string, unknown> }) => {
    const value = input.headers?.["x-test-user"];
    const userId = Array.isArray(value) ? value[0] : value;

    if (typeof userId !== "string" || userId.length === 0) {
      return null;
    }

    return {
      user: {
        id: userId,
        name: "Test User",
        email: "test@example.com",
        emailVerified: true,
        image: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      session: {
        id: "session-1",
        userId,
      },
    };
  });

  authHandlerMock.mockClear();

  prismaMock.githubInstallation.findMany.mockResolvedValue([]);
  prismaMock.repository.findMany.mockResolvedValue([]);
  prismaMock.repositoryAnalysis.findMany.mockResolvedValue([]);
  prismaMock.pullRequest.findMany.mockResolvedValue([]);
  prismaMock.pullRequestReview.findMany.mockResolvedValue([]);
  prismaMock.repositoryAnalysis.update.mockResolvedValue({});
  prismaMock.pullRequestReview.update.mockResolvedValue({});
});

async function request(
  method: string,
  path: string,
  options: {
    userId?: string;
    body?: unknown;
    rawBody?: string;
    redirect?: "follow" | "manual" | "error";
  } = {},
) {
  const headers: Record<string, string> = {};

  if (options.userId) {
    headers["x-test-user"] = options.userId;
  }

  let body: string | undefined;

  if (options.rawBody !== undefined) {
    headers["content-type"] = "application/json";
    body = options.rawBody;
  } else if (options.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  const response = await originalFetch(`${baseUrl}${path}`, {
    method,
    headers,
    body,
    redirect: options.redirect ?? "follow",
  });

  const text = await response.text();
  let parsed: any = null;

  if (text.length > 0) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  return {
    status: response.status,
    body: parsed,
    text,
    location: response.headers.get("location"),
  };
}

describe("app and authentication", () => {
  it("returns 404 for unknown routes", async () => {
    const response = await request("GET", "/api/v1/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      message: "Not found",
    });
  });

  it("delegates /api/auth requests to the Better Auth handler", async () => {
    const response = await request("POST", "/api/auth/sign-in/social", {
      rawBody: JSON.stringify({ provider: "github" }),
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      handledByAuth: true,
      method: "POST",
      url: "/api/auth/sign-in/social",
    });
    expect(authHandlerMock).toHaveBeenCalledTimes(1);
  });

  const protectedRoutes = [
    ["GET", "/api/v1/installations"],
    ["POST", "/api/v1/installations/github/install"],
    ["POST", `/api/v1/installations/${RESOURCE_ID}/sync`],
    ["GET", "/api/v1/repositories"],
    ["GET", `/api/v1/repositories/${RESOURCE_ID}`],
    ["POST", `/api/v1/repositories/${RESOURCE_ID}/index`],
    ["GET", `/api/v1/repositories/${RESOURCE_ID}/analyses`],
    ["POST", `/api/v1/repositories/${RESOURCE_ID}/analyses`],
    ["GET", `/api/v1/analyses/${RESOURCE_ID}`],
    ["GET", `/api/v1/repositories/${RESOURCE_ID}/pull-requests`],
    ["GET", `/api/v1/pull-requests/${RESOURCE_ID}`],
    ["GET", `/api/v1/pull-requests/${RESOURCE_ID}/reviews`],
    ["POST", `/api/v1/pull-requests/${RESOURCE_ID}/reviews`],
    ["GET", `/api/v1/reviews/${RESOURCE_ID}`],
    ["POST", `/api/v1/reviews/${RESOURCE_ID}/post-github`],
  ] as const;

  for (const [method, path] of protectedRoutes) {
    it(`requires authentication for ${method} ${path}`, async () => {
      const response = await request(method, path);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        success: false,
        message: "Unauthorized",
      });
    });
  }

  it("returns structured validation errors for invalid UUID params", async () => {
    const response = await request("GET", "/api/v1/analyses/not-a-uuid", {
      userId: TEST_USER_ID,
    });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toBe("Validation failed");
    expect(response.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: "id",
          message: expect.any(String),
        }),
      ]),
    );
  });
});

describe("installations", () => {
  it("lists the authenticated user's installations with repository counts", async () => {
    const installations = [
      {
        id: RESOURCE_ID,
        userId: TEST_USER_ID,
        installationId: "12345",
        accountLogin: "acme",
        accountType: "ORGANIZATION",
        _count: { repositories: 2 },
      },
    ];
    prismaMock.githubInstallation.findMany.mockResolvedValue(installations);

    const response = await request("GET", "/api/v1/installations", {
      userId: TEST_USER_ID,
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      message: "Fetched installations successfully.",
      installations,
    });
    expect(prismaMock.githubInstallation.findMany).toHaveBeenCalledWith({
      where: { userId: TEST_USER_ID },
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: { repositories: true },
        },
      },
    });
  });

  it("returns an empty list when the user has no installations", async () => {
    const response = await request("GET", "/api/v1/installations", {
      userId: TEST_USER_ID,
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      message: "Fetched installations successfully.",
      installations: [],
    });
  });

  it("queues an installation sync for an owned installation", async () => {
    prismaMock.githubInstallation.findFirst.mockResolvedValue({
      id: RESOURCE_ID,
    });

    const response = await request(
      "POST",
      `/api/v1/installations/${RESOURCE_ID}/sync`,
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(202);
    expect(response.body).toEqual({
      success: true,
      message: "Installation sync queued",
      jobId: "job-123",
    });
    expect(prismaMock.githubInstallation.findFirst).toHaveBeenCalledWith({
      where: {
        id: RESOURCE_ID,
        userId: TEST_USER_ID,
      },
      select: { id: true },
    });
    expect(enqueueMock).toHaveBeenCalledWith(JOB_NAMES.SYNC_INSTALLATION, {
      githubInstallationId: RESOURCE_ID,
    });
  });

  it("returns 404 when syncing an installation that does not belong to the user", async () => {
    prismaMock.githubInstallation.findFirst.mockResolvedValue(null);

    const response = await request(
      "POST",
      `/api/v1/installations/${RESOURCE_ID}/sync`,
      { userId: OTHER_USER_ID },
    );

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      message: "No installation found",
    });
    expect(enqueueMock).not.toHaveBeenCalled();
  });

  it("rejects an invalid installation id before querying the database", async () => {
    const response = await request(
      "POST",
      "/api/v1/installations/not-a-uuid/sync",
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Validation failed");
    expect(prismaMock.githubInstallation.findFirst).not.toHaveBeenCalled();
    expect(enqueueMock).not.toHaveBeenCalled();
  });

  it("creates a GitHub App install URL with signed user state", async () => {
    const response = await request(
      "POST",
      "/api/v1/installations/github/install",
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe("GitHub App installation URL created");

    const url = new URL(response.body.url);
    expect(url.origin).toBe("https://github.com");
    expect(url.pathname).toBe("/apps/onedev-test/installations/new");
    expect(url.searchParams.get("state")).toBeTruthy();
    expect(url.searchParams.get("state")?.split(".")).toHaveLength(2);
  });

  it("looks up the GitHub App slug when GITHUB_APP_SLUG is not configured", async () => {
    const previousSlug = process.env.GITHUB_APP_SLUG;
    delete process.env.GITHUB_APP_SLUG;

    const githubRequests: string[] = [];
    globalThis.fetch = (async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;

      if (url.startsWith("https://api.github.com/")) {
        githubRequests.push(url);
        return Response.json({ slug: "resolved-slug" });
      }

      return originalFetch(input, init);
    }) as typeof fetch;

    try {
      const response = await request(
        "POST",
        "/api/v1/installations/github/install",
        { userId: TEST_USER_ID },
      );

      expect(response.status).toBe(200);
      expect(new URL(response.body.url).pathname).toBe(
        "/apps/resolved-slug/installations/new",
      );
      expect(githubRequests).toEqual(["https://api.github.com/app"]);
    } finally {
      globalThis.fetch = originalFetch;
      process.env.GITHUB_APP_SLUG = previousSlug;
    }
  });

  it("handles the GitHub App setup callback, stores the installation, and queues sync", async () => {
    const installResponse = await request(
      "POST",
      "/api/v1/installations/github/install",
      { userId: TEST_USER_ID },
    );
    const state = new URL(installResponse.body.url).searchParams.get("state")!;

    const githubRequests: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = (async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;

      if (url.startsWith("https://api.github.com/")) {
        githubRequests.push({ url, init });
        return Response.json({
          id: 98765,
          account: { login: "acme", type: "Organization" },
        });
      }

      return originalFetch(input, init);
    }) as typeof fetch;

    try {
      prismaMock.githubInstallation.upsert.mockResolvedValue({
        id: RESOURCE_ID,
        userId: TEST_USER_ID,
        installationId: "98765",
        accountLogin: "acme",
        accountType: "ORGANIZATION",
      });

      const query = new URLSearchParams({
        installation_id: "98765",
        setup_action: "install",
        state,
      });
      const response = await request(
        "GET",
        `/api/v1/installations/github/callback?${query.toString()}`,
        { redirect: "manual" },
      );

      expect(response.status).toBe(302);
      expect(response.location).toBe(
        "http://localhost:3000/installations?installed=1",
      );
      expect(githubRequests).toHaveLength(1);
      expect(githubRequests[0]!.url).toBe(
        "https://api.github.com/app/installations/98765",
      );
      expect(
        (githubRequests[0]!.init?.headers as Record<string, string>)
          .Authorization,
      ).toMatch(/^Bearer [^.]+\.[^.]+\.[^.]+$/);

      expect(prismaMock.githubInstallation.upsert).toHaveBeenCalledWith({
        where: { installationId: "98765" },
        create: {
          userId: TEST_USER_ID,
          installationId: "98765",
          accountLogin: "acme",
          accountType: "ORGANIZATION",
        },
        update: {
          userId: TEST_USER_ID,
          accountLogin: "acme",
          accountType: "ORGANIZATION",
        },
      });
      expect(enqueueMock).toHaveBeenCalledWith(JOB_NAMES.SYNC_INSTALLATION, {
        githubInstallationId: RESOURCE_ID,
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("handles GitHub-initiated installation updates without state", async () => {
    globalThis.fetch = (async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;

      if (url.startsWith("https://api.github.com/")) {
        return Response.json({
          id: 98765,
          account: { login: "acme-renamed", type: "User" },
        });
      }

      return originalFetch(input, init);
    }) as typeof fetch;

    try {
      prismaMock.githubInstallation.findUnique.mockResolvedValue({
        userId: TEST_USER_ID,
      });
      prismaMock.githubInstallation.upsert.mockResolvedValue({
        id: RESOURCE_ID,
        userId: TEST_USER_ID,
        installationId: "98765",
        accountLogin: "acme-renamed",
        accountType: "USER",
      });

      const query = new URLSearchParams({
        installation_id: "98765",
        setup_action: "update",
      });
      const response = await request(
        "GET",
        `/api/v1/installations/github/callback?${query.toString()}`,
        { redirect: "manual" },
      );

      expect(response.status).toBe(302);
      expect(response.location).toBe(
        "http://localhost:3000/installations?installed=1",
      );
      expect(prismaMock.githubInstallation.findUnique).toHaveBeenCalledWith({
        where: { installationId: "98765" },
        select: { userId: true },
      });
      expect(prismaMock.githubInstallation.upsert).toHaveBeenCalledWith({
        where: { installationId: "98765" },
        create: {
          userId: TEST_USER_ID,
          installationId: "98765",
          accountLogin: "acme-renamed",
          accountType: "USER",
        },
        update: {
          userId: TEST_USER_ID,
          accountLogin: "acme-renamed",
          accountType: "USER",
        },
      });
      expect(enqueueMock).toHaveBeenCalledWith(JOB_NAMES.SYNC_INSTALLATION, {
        githubInstallationId: RESOURCE_ID,
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("redirects with an error for an invalid GitHub install state", async () => {
    const query = new URLSearchParams({
      installation_id: "98765",
      setup_action: "install",
      state: "invalid.state",
    });
    const response = await request(
      "GET",
      `/api/v1/installations/github/callback?${query.toString()}`,
      { redirect: "manual" },
    );

    expect(response.status).toBe(302);
    expect(response.location).toBe(
      "http://localhost:3000/installations?error=github_install",
    );
    expect(prismaMock.githubInstallation.upsert).not.toHaveBeenCalled();
    expect(enqueueMock).not.toHaveBeenCalled();
  });

  it("redirects with an error when callback query params are invalid", async () => {
    const response = await request(
      "GET",
      "/api/v1/installations/github/callback?installation_id=abc",
      { redirect: "manual" },
    );

    expect(response.status).toBe(302);
    expect(response.location).toBe(
      "http://localhost:3000/installations?error=github_install",
    );
    expect(prismaMock.githubInstallation.upsert).not.toHaveBeenCalled();
  });
});

describe("repositories", () => {
  it("lists the authenticated user's repositories", async () => {
    const repositories = [
      {
        id: RESOURCE_ID,
        userId: TEST_USER_ID,
        name: "onedev",
      },
    ];
    prismaMock.repository.findMany.mockResolvedValue(repositories);

    const response = await request("GET", "/api/v1/repositories", {
      userId: TEST_USER_ID,
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      message: "Fetched repositories successfully",
      repositories,
    });
    expect(prismaMock.repository.findMany).toHaveBeenCalledWith({
      where: { userId: TEST_USER_ID },
      orderBy: { updatedAt: "desc" },
    });
  });

  it("returns a repository owned by the user", async () => {
    const repository = {
      id: RESOURCE_ID,
      userId: TEST_USER_ID,
      name: "onedev",
    };
    prismaMock.repository.findUnique.mockResolvedValue(repository);

    const response = await request(
      "GET",
      `/api/v1/repositories/${RESOURCE_ID}`,
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      message: "Repository fetched successfully",
      repository,
    });
    expect(prismaMock.repository.findUnique).toHaveBeenCalledWith({
      where: {
        id: RESOURCE_ID,
        userId: TEST_USER_ID,
      },
    });
  });

  it("returns 404 for a missing repository", async () => {
    prismaMock.repository.findUnique.mockResolvedValue(null);

    const response = await request(
      "GET",
      `/api/v1/repositories/${RESOURCE_ID}`,
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      message: "Repository not found",
    });
  });

  it("queues repository indexing without an explicit commit SHA", async () => {
    prismaMock.repository.findUnique.mockResolvedValue({ id: RESOURCE_ID });

    const response = await request(
      "POST",
      `/api/v1/repositories/${RESOURCE_ID}/index`,
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(202);
    expect(response.body).toEqual({
      success: true,
      message: "Repository indexing queued",
      jobId: "job-123",
    });
    expect(prismaMock.repository.findUnique).toHaveBeenCalledWith({
      where: {
        id: RESOURCE_ID,
        userId: TEST_USER_ID,
      },
      select: { id: true },
    });
    expect(enqueueMock).toHaveBeenCalledWith(JOB_NAMES.INDEX_REPOSITORY, {
      repositoryId: RESOURCE_ID,
    });
  });

  it("queues repository indexing with an explicit commit SHA", async () => {
    prismaMock.repository.findUnique.mockResolvedValue({ id: RESOURCE_ID });

    const response = await request(
      "POST",
      `/api/v1/repositories/${RESOURCE_ID}/index`,
      {
        userId: TEST_USER_ID,
        body: { commitSha: SHA },
      },
    );

    expect(response.status).toBe(202);
    expect(enqueueMock).toHaveBeenCalledWith(JOB_NAMES.INDEX_REPOSITORY, {
      repositoryId: RESOURCE_ID,
      commitSha: SHA,
    });
  });

  it("returns 404 when indexing a repository not owned by the user", async () => {
    prismaMock.repository.findUnique.mockResolvedValue(null);

    const response = await request(
      "POST",
      `/api/v1/repositories/${RESOURCE_ID}/index`,
      { userId: OTHER_USER_ID },
    );

    expect(response.status).toBe(404);
    expect(enqueueMock).not.toHaveBeenCalled();
  });

  it("rejects invalid and unexpected index request body fields", async () => {
    const invalidSha = await request(
      "POST",
      `/api/v1/repositories/${RESOURCE_ID}/index`,
      {
        userId: TEST_USER_ID,
        body: { commitSha: "not-a-sha" },
      },
    );

    expect(invalidSha.status).toBe(400);
    expect(invalidSha.body.message).toBe("Validation failed");
    expect(prismaMock.repository.findUnique).not.toHaveBeenCalled();

    const unknownField = await request(
      "POST",
      `/api/v1/repositories/${RESOURCE_ID}/index`,
      {
        userId: TEST_USER_ID,
        body: { unexpected: true },
      },
    );

    expect(unknownField.status).toBe(400);
    expect(prismaMock.repository.findUnique).not.toHaveBeenCalled();
  });
});

describe("repository analyses", () => {
  it("lists analyses using repoId and omits architectureJson", async () => {
    const analyses = [
      {
        id: SECONDARY_ID,
        status: "COMPLETED",
        commitSha: SHA,
        _count: { findings: 3 },
      },
    ];
    prismaMock.repository.findUnique.mockResolvedValue({ id: RESOURCE_ID });
    prismaMock.repositoryAnalysis.findMany.mockResolvedValue(analyses);

    const response = await request(
      "GET",
      `/api/v1/repositories/${RESOURCE_ID}/analyses`,
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      analyses,
    });

    const findManyCall = prismaMock.repositoryAnalysis.findMany.mock.calls[0]?.[0];
    expect(findManyCall).toBeDefined();
    expect(findManyCall.where).toEqual({ repoId: RESOURCE_ID });
    expect(findManyCall.orderBy).toEqual({ createdAt: "desc" });
    expect(findManyCall.select.architectureJson).toBeUndefined();
    expect(findManyCall.select._count).toEqual({
      select: { findings: true },
    });
  });

  it("returns 404 when listing analyses for a missing repository", async () => {
    prismaMock.repository.findUnique.mockResolvedValue(null);

    const response = await request(
      "GET",
      `/api/v1/repositories/${RESOURCE_ID}/analyses`,
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(404);
    expect(prismaMock.repositoryAnalysis.findMany).not.toHaveBeenCalled();
  });

  it("creates and queues an analysis for a repository commit", async () => {
    const analysis = {
      id: SECONDARY_ID,
      userId: TEST_USER_ID,
      repoId: RESOURCE_ID,
      commitSha: SHA,
      status: "QUEUED",
    };
    prismaMock.repository.findUnique.mockResolvedValue({ id: RESOURCE_ID });
    prismaMock.repositoryAnalysis.create.mockResolvedValue(analysis);

    const response = await request(
      "POST",
      `/api/v1/repositories/${RESOURCE_ID}/analyses`,
      {
        userId: TEST_USER_ID,
        body: { commitSha: SHA },
      },
    );

    expect(response.status).toBe(202);
    expect(response.body).toEqual({
      success: true,
      message: "Repository analysis queued",
      analysisId: SECONDARY_ID,
      status: "QUEUED",
      jobId: "job-123",
    });
    expect(prismaMock.repositoryAnalysis.create).toHaveBeenCalledWith({
      data: {
        userId: TEST_USER_ID,
        repoId: RESOURCE_ID,
        commitSha: SHA,
        prompt: null,
        status: "QUEUED",
      },
    });
    expect(enqueueMock).toHaveBeenCalledWith(JOB_NAMES.ANALYZE_REPOSITORY, {
      repositoryAnalysisId: SECONDARY_ID,
    });
  });

  it("stores a user prompt when creating an analysis", async () => {
    const analysis = {
      id: SECONDARY_ID,
      userId: TEST_USER_ID,
      repoId: RESOURCE_ID,
      commitSha: SHA,
      prompt: "Focus on authentication",
      status: "QUEUED",
    };
    prismaMock.repository.findUnique.mockResolvedValue({ id: RESOURCE_ID });
    prismaMock.repositoryAnalysis.create.mockResolvedValue(analysis);

    const response = await request(
      "POST",
      `/api/v1/repositories/${RESOURCE_ID}/analyses`,
      {
        userId: TEST_USER_ID,
        body: { commitSha: SHA, prompt: "Focus on authentication" },
      },
    );

    expect(response.status).toBe(202);
    expect(prismaMock.repositoryAnalysis.create).toHaveBeenCalledWith({
      data: {
        userId: TEST_USER_ID,
        repoId: RESOURCE_ID,
        commitSha: SHA,
        prompt: "Focus on authentication",
        status: "QUEUED",
      },
    });
  });

  it("allows multiple analyses for the same commit with different prompts", async () => {
    const analysis = {
      id: SECONDARY_ID,
      userId: TEST_USER_ID,
      repoId: RESOURCE_ID,
      commitSha: SHA,
      prompt: "Explain the authentication flow",
      status: "QUEUED",
    };
    prismaMock.repository.findUnique.mockResolvedValue({ id: RESOURCE_ID });
    prismaMock.repositoryAnalysis.create.mockResolvedValue(analysis);

    const response = await request(
      "POST",
      `/api/v1/repositories/${RESOURCE_ID}/analyses`,
      {
        userId: TEST_USER_ID,
        body: { commitSha: SHA, prompt: "Explain the authentication flow" },
      },
    );

    expect(response.status).toBe(202);
    expect(prismaMock.repositoryAnalysis.create).toHaveBeenCalledWith({
      data: {
        userId: TEST_USER_ID,
        repoId: RESOURCE_ID,
        commitSha: SHA,
        prompt: "Explain the authentication flow",
        status: "QUEUED",
      },
    });
    expect(enqueueMock).toHaveBeenCalledWith(JOB_NAMES.ANALYZE_REPOSITORY, {
      repositoryAnalysisId: SECONDARY_ID,
    });
  });

  it("resolves the latest default branch commit when commitSha is omitted", async () => {
    const githubRequests: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = (async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;

      if (url.startsWith("https://api.github.com/")) {
        githubRequests.push({ url, init });

        if (url.endsWith("/access_tokens")) {
          return Response.json({ token: "ghs_test_token" });
        }

        if (url.includes("/repos/acme/onedev/commits")) {
          return Response.json([{ sha: SHA }]);
        }
      }

      return originalFetch(input, init);
    }) as typeof fetch;

    try {
      prismaMock.repository.findUnique.mockResolvedValue({
        id: RESOURCE_ID,
        url: "https://github.com/acme/onedev",
        defaultBranch: "main",
        githubInstallation: { installationId: "98765" },
      });
      prismaMock.repositoryAnalysis.create.mockResolvedValue({
        id: SECONDARY_ID,
        userId: TEST_USER_ID,
        repoId: RESOURCE_ID,
        commitSha: SHA,
        status: "QUEUED",
      });

      const response = await request(
        "POST",
        `/api/v1/repositories/${RESOURCE_ID}/analyses`,
        {
          userId: TEST_USER_ID,
          body: { prompt: "Explain the authentication flow" },
        },
      );

      expect(response.status).toBe(202);
      expect(prismaMock.repositoryAnalysis.create).toHaveBeenCalledWith({
        data: {
          userId: TEST_USER_ID,
          repoId: RESOURCE_ID,
          commitSha: SHA,
          prompt: "Explain the authentication flow",
          status: "QUEUED",
        },
      });
      expect(githubRequests.map((entry) => entry.url)).toEqual([
        "https://api.github.com/app/installations/98765/access_tokens",
        "https://api.github.com/repos/acme/onedev/commits?sha=main&per_page=1",
      ]);
      expect(githubRequests[0]!.init?.method).toBe("POST");
      expect(
        (githubRequests[1]!.init?.headers as Record<string, string>)
          .Authorization,
      ).toBe("Bearer ghs_test_token");
      expect(enqueueMock).toHaveBeenCalledWith(JOB_NAMES.ANALYZE_REPOSITORY, {
        repositoryAnalysisId: SECONDARY_ID,
      });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("returns 502 when the latest commit cannot be resolved", async () => {
    globalThis.fetch = (async (
      input: string | URL | Request,
      init?: RequestInit,
    ) => {
      const url =
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;

      if (url.startsWith("https://api.github.com/")) {
        return new Response("upstream error", { status: 500 });
      }

      return originalFetch(input, init);
    }) as typeof fetch;

    try {
      prismaMock.repository.findUnique.mockResolvedValue({
        id: RESOURCE_ID,
        url: "https://github.com/acme/onedev",
        defaultBranch: "main",
        githubInstallation: { installationId: "98765" },
      });

      const response = await request(
        "POST",
        `/api/v1/repositories/${RESOURCE_ID}/analyses`,
        {
          userId: TEST_USER_ID,
          body: {},
        },
      );

      expect(response.status).toBe(502);
      expect(response.body).toEqual({
        success: false,
        message: "Unable to resolve the latest commit for the default branch",
      });
      expect(prismaMock.repositoryAnalysis.create).not.toHaveBeenCalled();
      expect(enqueueMock).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("returns 404 when creating an analysis for a missing repository", async () => {
    prismaMock.repository.findUnique.mockResolvedValue(null);

    const response = await request(
      "POST",
      `/api/v1/repositories/${RESOURCE_ID}/analyses`,
      {
        userId: OTHER_USER_ID,
        body: { commitSha: SHA },
      },
    );

    expect(response.status).toBe(404);
    expect(enqueueMock).not.toHaveBeenCalled();
  });

  it("rejects an invalid commit SHA on analysis creation", async () => {
    const invalidSha = await request(
      "POST",
      `/api/v1/repositories/${RESOURCE_ID}/analyses`,
      {
        userId: TEST_USER_ID,
        body: { commitSha: "nope" },
      },
    );

    expect(invalidSha.status).toBe(400);
    expect(prismaMock.repository.findUnique).not.toHaveBeenCalled();
  });

  it("marks a created analysis as FAILED when enqueueing fails", async () => {
    const analysis = {
      id: SECONDARY_ID,
      userId: TEST_USER_ID,
      repoId: RESOURCE_ID,
      commitSha: SHA,
      status: "QUEUED",
    };
    prismaMock.repository.findUnique.mockResolvedValue({ id: RESOURCE_ID });
    prismaMock.repositoryAnalysis.create.mockResolvedValue(analysis);
    enqueueMock.mockRejectedValue(new Error("queue down"));

    const response = await request(
      "POST",
      `/api/v1/repositories/${RESOURCE_ID}/analyses`,
      {
        userId: TEST_USER_ID,
        body: { commitSha: SHA },
      },
    );

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      message: "Internal server error",
    });
    expect(prismaMock.repositoryAnalysis.update).toHaveBeenCalledWith({
      where: { id: SECONDARY_ID },
      data: { status: "FAILED" },
    });
  });

  it("returns an analysis with findings and repository details", async () => {
    const analysis = {
      id: SECONDARY_ID,
      userId: TEST_USER_ID,
      repoId: RESOURCE_ID,
      status: "COMPLETED",
      findings: [{ id: RESOURCE_ID, title: "Finding" }],
      repository: {
        id: RESOURCE_ID,
        name: "onedev",
        url: "https://github.com/acme/onedev",
        defaultBranch: "main",
      },
    };
    prismaMock.repositoryAnalysis.findFirst.mockResolvedValue(analysis);

    const response = await request(
      "GET",
      `/api/v1/analyses/${SECONDARY_ID}`,
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      analysis,
    });

    const findFirstCall = prismaMock.repositoryAnalysis.findFirst.mock.calls[0]?.[0];
    expect(findFirstCall.where).toEqual({
      id: SECONDARY_ID,
      userId: TEST_USER_ID,
    });
    expect(findFirstCall.include.findings.orderBy).toEqual({
      createdAt: "asc",
    });
    expect(findFirstCall.include.repository.select).toEqual({
      id: true,
      name: true,
      url: true,
      defaultBranch: true,
    });
  });

  it("returns 404 for a missing analysis", async () => {
    prismaMock.repositoryAnalysis.findFirst.mockResolvedValue(null);

    const response = await request(
      "GET",
      `/api/v1/analyses/${SECONDARY_ID}`,
      { userId: OTHER_USER_ID },
    );

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      message: "Analysis not found",
    });
  });
});

describe("pull requests", () => {
  it("lists pull requests for a repository and serializes prId", async () => {
    const pullRequests = [
      {
        id: RESOURCE_ID,
        repoId: SECONDARY_ID,
        prId: 9007199254740993n,
        number: 12,
        title: "Add pull request endpoints",
        _count: { reviews: 2 },
      },
    ];
    prismaMock.repository.findUnique.mockResolvedValue({ id: SECONDARY_ID });
    prismaMock.pullRequest.findMany.mockResolvedValue(pullRequests);

    const response = await request(
      "GET",
      `/api/v1/repositories/${SECONDARY_ID}/pull-requests`,
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      pullRequests: [
        {
          id: RESOURCE_ID,
          repoId: SECONDARY_ID,
          prId: "9007199254740993",
          number: 12,
          title: "Add pull request endpoints",
          _count: { reviews: 2 },
        },
      ],
    });
    expect(prismaMock.pullRequest.findMany).toHaveBeenCalledWith({
      where: { repoId: SECONDARY_ID },
      orderBy: { updatedAt: "desc" },
      include: {
        _count: {
          select: { reviews: true },
        },
      },
    });
  });

  it("returns 404 when listing pull requests for a missing repository", async () => {
    prismaMock.repository.findUnique.mockResolvedValue(null);

    const response = await request(
      "GET",
      `/api/v1/repositories/${SECONDARY_ID}/pull-requests`,
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(404);
    expect(prismaMock.pullRequest.findMany).not.toHaveBeenCalled();
  });

  it("returns a pull request with repository and reviews serialized", async () => {
    const pullRequest = {
      id: RESOURCE_ID,
      repoId: SECONDARY_ID,
      prId: 42n,
      number: 1,
      title: "PR title",
      repository: {
        id: SECONDARY_ID,
        name: "onedev",
        url: "https://github.com/acme/onedev",
        defaultBranch: "main",
      },
      reviews: [
        {
          id: SECONDARY_ID,
          status: "COMPLETED",
          _count: { findings: 1 },
        },
      ],
      _count: { reviews: 1 },
    };
    prismaMock.pullRequest.findFirst.mockResolvedValue(pullRequest);

    const response = await request(
      "GET",
      `/api/v1/pull-requests/${RESOURCE_ID}`,
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.pullRequest.prId).toBe("42");
    expect(response.body.pullRequest.reviews).toHaveLength(1);

    const findFirstCall = prismaMock.pullRequest.findFirst.mock.calls[0]?.[0];
    expect(findFirstCall.where).toEqual({
      id: RESOURCE_ID,
      repository: {
        userId: TEST_USER_ID,
      },
    });
  });

  it("returns 404 for a missing pull request", async () => {
    prismaMock.pullRequest.findFirst.mockResolvedValue(null);

    const response = await request(
      "GET",
      `/api/v1/pull-requests/${RESOURCE_ID}`,
      { userId: OTHER_USER_ID },
    );

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      message: "Pull request not found",
    });
  });

  it("lists reviews for an owned pull request", async () => {
    const reviews = [
      {
        id: SECONDARY_ID,
        pullRequestId: RESOURCE_ID,
        headSha: SHA,
        status: "COMPLETED",
        _count: { findings: 2 },
      },
    ];
    prismaMock.pullRequest.findFirst.mockResolvedValue({ id: RESOURCE_ID });
    prismaMock.pullRequestReview.findMany.mockResolvedValue(reviews);

    const response = await request(
      "GET",
      `/api/v1/pull-requests/${RESOURCE_ID}/reviews`,
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      reviews,
    });
    expect(prismaMock.pullRequestReview.findMany).toHaveBeenCalledWith({
      where: { pullRequestId: RESOURCE_ID },
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: { findings: true },
        },
      },
    });
  });

  it("returns 404 when listing reviews for a missing pull request", async () => {
    prismaMock.pullRequest.findFirst.mockResolvedValue(null);

    const response = await request(
      "GET",
      `/api/v1/pull-requests/${RESOURCE_ID}/reviews`,
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(404);
    expect(prismaMock.pullRequestReview.findMany).not.toHaveBeenCalled();
  });

  it("creates and queues a review using the PR head SHA by default", async () => {
    const review = {
      id: SECONDARY_ID,
      pullRequestId: RESOURCE_ID,
      headSha: SHA,
      status: "QUEUED",
    };
    prismaMock.pullRequest.findFirst.mockResolvedValue({
      id: RESOURCE_ID,
      headSha: SHA,
    });
    prismaMock.pullRequestReview.create.mockResolvedValue(review);

    const response = await request(
      "POST",
      `/api/v1/pull-requests/${RESOURCE_ID}/reviews`,
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(202);
    expect(response.body).toEqual({
      success: true,
      message: "Pull request review queued",
      reviewId: SECONDARY_ID,
      status: "QUEUED",
      jobId: "job-123",
    });
    expect(prismaMock.pullRequestReview.create).toHaveBeenCalledWith({
      data: {
        pullRequestId: RESOURCE_ID,
        headSha: SHA,
        prompt: null,
        status: "QUEUED",
      },
    });
    expect(enqueueMock).toHaveBeenCalledWith(JOB_NAMES.REVIEW_PULL_REQUEST, {
      pullRequestReviewId: SECONDARY_ID,
    });
  });

  it("stores a user prompt when creating a review", async () => {
    prismaMock.pullRequest.findFirst.mockResolvedValue({
      id: RESOURCE_ID,
      headSha: SHA,
    });
    prismaMock.pullRequestReview.create.mockResolvedValue({
      id: SECONDARY_ID,
      pullRequestId: RESOURCE_ID,
      headSha: SHA,
      prompt: "Check input validation",
      status: "QUEUED",
    });

    const response = await request(
      "POST",
      `/api/v1/pull-requests/${RESOURCE_ID}/reviews`,
      {
        userId: TEST_USER_ID,
        body: { prompt: "Check input validation" },
      },
    );

    expect(response.status).toBe(202);
    expect(prismaMock.pullRequestReview.create).toHaveBeenCalledWith({
      data: {
        pullRequestId: RESOURCE_ID,
        headSha: SHA,
        prompt: "Check input validation",
        status: "QUEUED",
      },
    });
  });

  it("uses an explicitly supplied head SHA when creating a review", async () => {
    prismaMock.pullRequest.findFirst.mockResolvedValue({
      id: RESOURCE_ID,
      headSha: SHA,
    });
    prismaMock.pullRequestReview.create.mockResolvedValue({
      id: SECONDARY_ID,
      pullRequestId: RESOURCE_ID,
      headSha: SECONDARY_SHA,
      status: "QUEUED",
    });

    const response = await request(
      "POST",
      `/api/v1/pull-requests/${RESOURCE_ID}/reviews`,
      {
        userId: TEST_USER_ID,
        body: { headSha: SECONDARY_SHA },
      },
    );

    expect(response.status).toBe(202);
    expect(prismaMock.pullRequestReview.create).toHaveBeenCalledWith({
      data: {
        pullRequestId: RESOURCE_ID,
        headSha: SECONDARY_SHA,
        prompt: null,
        status: "QUEUED",
      },
    });
  });

  it("allows queuing another review for the same commit", async () => {
    prismaMock.pullRequest.findFirst.mockResolvedValue({
      id: RESOURCE_ID,
      headSha: SHA,
    });
    prismaMock.pullRequestReview.create.mockResolvedValue({
      id: SECONDARY_ID,
      pullRequestId: RESOURCE_ID,
      headSha: SHA,
      prompt: "Explain the new validation logic",
      status: "QUEUED",
    });

    const response = await request(
      "POST",
      `/api/v1/pull-requests/${RESOURCE_ID}/reviews`,
      {
        userId: TEST_USER_ID,
        body: { prompt: "Explain the new validation logic" },
      },
    );

    expect(response.status).toBe(202);
    expect(prismaMock.pullRequestReview.create).toHaveBeenCalledWith({
      data: {
        pullRequestId: RESOURCE_ID,
        headSha: SHA,
        prompt: "Explain the new validation logic",
        status: "QUEUED",
      },
    });
    expect(enqueueMock).toHaveBeenCalledWith(JOB_NAMES.REVIEW_PULL_REQUEST, {
      pullRequestReviewId: SECONDARY_ID,
    });
  });

  it("returns 404 when creating a review for a missing pull request", async () => {
    prismaMock.pullRequest.findFirst.mockResolvedValue(null);

    const response = await request(
      "POST",
      `/api/v1/pull-requests/${RESOURCE_ID}/reviews`,
      { userId: OTHER_USER_ID },
    );

    expect(response.status).toBe(404);
    expect(prismaMock.pullRequestReview.create).not.toHaveBeenCalled();
    expect(enqueueMock).not.toHaveBeenCalled();
  });

  it("validates the head SHA when creating a review", async () => {
    const invalidSha = await request(
      "POST",
      `/api/v1/pull-requests/${RESOURCE_ID}/reviews`,
      {
        userId: TEST_USER_ID,
        body: { headSha: "bad" },
      },
    );

    expect(invalidSha.status).toBe(400);
    expect(invalidSha.body.message).toBe("Validation failed");

    const unknownField = await request(
      "POST",
      `/api/v1/pull-requests/${RESOURCE_ID}/reviews`,
      {
        userId: TEST_USER_ID,
        body: { commitSha: SHA },
      },
    );

    expect(unknownField.status).toBe(400);
    expect(prismaMock.pullRequest.findFirst).not.toHaveBeenCalled();
  });

  it("marks a created review as FAILED when enqueueing fails", async () => {
    const review = {
      id: SECONDARY_ID,
      pullRequestId: RESOURCE_ID,
      headSha: SHA,
      status: "QUEUED",
    };
    prismaMock.pullRequest.findFirst.mockResolvedValue({
      id: RESOURCE_ID,
      headSha: SHA,
    });
    prismaMock.pullRequestReview.create.mockResolvedValue(review);
    enqueueMock.mockRejectedValue(new Error("queue down"));

    const response = await request(
      "POST",
      `/api/v1/pull-requests/${RESOURCE_ID}/reviews`,
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      message: "Internal server error",
    });
    expect(prismaMock.pullRequestReview.update).toHaveBeenCalledWith({
      where: { id: SECONDARY_ID },
      data: { status: "FAILED" },
    });
  });
});

describe("reviews", () => {
  it("returns a review with findings and serialized pull request", async () => {
    const review = {
      id: SECONDARY_ID,
      pullRequestId: RESOURCE_ID,
      headSha: SHA,
      status: "COMPLETED",
      findings: [{ id: RESOURCE_ID, title: "Finding" }],
      pullRequest: {
        id: RESOURCE_ID,
        prId: 77n,
        number: 7,
        repository: {
          id: SECONDARY_ID,
          name: "onedev",
          url: "https://github.com/acme/onedev",
          defaultBranch: "main",
        },
      },
    };
    prismaMock.pullRequestReview.findFirst.mockResolvedValue(review);

    const response = await request("GET", `/api/v1/reviews/${SECONDARY_ID}`, {
      userId: TEST_USER_ID,
    });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.review.id).toBe(SECONDARY_ID);
    expect(response.body.review.findings).toEqual(review.findings);
    expect(response.body.review.pullRequest.prId).toBe("77");
    expect(response.body.review.pullRequest.repository.name).toBe("onedev");

    const findFirstCall = prismaMock.pullRequestReview.findFirst.mock.calls[0]?.[0];
    expect(findFirstCall.where).toEqual({
      id: SECONDARY_ID,
      pullRequest: {
        repository: {
          userId: TEST_USER_ID,
        },
      },
    });
    expect(findFirstCall.include.findings.orderBy).toEqual({
      createdAt: "asc",
    });
  });

  it("returns 404 for a missing review", async () => {
    prismaMock.pullRequestReview.findFirst.mockResolvedValue(null);

    const response = await request("GET", `/api/v1/reviews/${SECONDARY_ID}`, {
      userId: OTHER_USER_ID,
    });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      message: "Review not found",
    });
  });

  it("queues posting a completed review to GitHub", async () => {
    prismaMock.pullRequestReview.findFirst.mockResolvedValue({
      id: SECONDARY_ID,
      status: "COMPLETED",
    });

    const response = await request(
      "POST",
      `/api/v1/reviews/${SECONDARY_ID}/post-github`,
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(202);
    expect(response.body).toEqual({
      success: true,
      message: "Review posting queued",
      reviewId: SECONDARY_ID,
      jobId: "job-123",
    });
    expect(prismaMock.pullRequestReview.findFirst).toHaveBeenCalledWith({
      where: {
        id: SECONDARY_ID,
        pullRequest: {
          repository: {
            userId: TEST_USER_ID,
          },
        },
      },
      select: {
        id: true,
        status: true,
      },
    });
    expect(enqueueMock).toHaveBeenCalledWith(JOB_NAMES.POST_GITHUB_REVIEW, {
      pullRequestReviewId: SECONDARY_ID,
    });
  });

  it("rejects posting a review that is not completed", async () => {
    prismaMock.pullRequestReview.findFirst.mockResolvedValue({
      id: SECONDARY_ID,
      status: "RUNNING",
    });

    const response = await request(
      "POST",
      `/api/v1/reviews/${SECONDARY_ID}/post-github`,
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      success: false,
      message: "Only completed reviews can be posted to GitHub",
      status: "RUNNING",
    });
    expect(enqueueMock).not.toHaveBeenCalled();
  });

  it("returns 404 when posting a missing review", async () => {
    prismaMock.pullRequestReview.findFirst.mockResolvedValue(null);

    const response = await request(
      "POST",
      `/api/v1/reviews/${SECONDARY_ID}/post-github`,
      { userId: OTHER_USER_ID },
    );

    expect(response.status).toBe(404);
    expect(enqueueMock).not.toHaveBeenCalled();
  });

  it("rejects invalid review ids", async () => {
    const response = await request(
      "POST",
      "/api/v1/reviews/not-a-uuid/post-github",
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Validation failed");
    expect(prismaMock.pullRequestReview.findFirst).not.toHaveBeenCalled();
    expect(enqueueMock).not.toHaveBeenCalled();
  });

  it("returns 500 when queueing a GitHub review post fails", async () => {
    prismaMock.pullRequestReview.findFirst.mockResolvedValue({
      id: SECONDARY_ID,
      status: "COMPLETED",
    });
    enqueueMock.mockRejectedValue(new Error("queue down"));

    const response = await request(
      "POST",
      `/api/v1/reviews/${SECONDARY_ID}/post-github`,
      { userId: TEST_USER_ID },
    );

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      success: false,
      message: "Internal server error",
    });
  });
});
