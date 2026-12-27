import { afterEach, describe, expect, test } from "bun:test";

import {
  ApiError,
  createPullRequestReview,
  createRepositoryAnalysis,
  getAnalysis,
  getErrorMessage,
  getRepository,
  indexRepository,
  listInstallations,
  listRepositoryPullRequests,
  postReviewToGithub,
  startGithubInstallation,
  syncInstallation,
} from "../src/lib/api";

const originalFetch = globalThis.fetch;

interface CapturedRequest {
  url: string;
  init: RequestInit | undefined;
}

function mockFetch(
  handler: (request: CapturedRequest) => Response | Promise<Response>,
) {
  const requests: CapturedRequest[] = [];
  globalThis.fetch = (async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    const request = { url: String(input), init };
    requests.push(request);
    return handler(request);
  }) as typeof fetch;
  return requests;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("web API client", () => {
  test("lists installations with credentials and parses the envelope", async () => {
    const requests = mockFetch(() =>
      jsonResponse({
        success: true,
        installations: [
          {
            id: "inst-1",
            userId: "user-1",
            installationId: "12345",
            accountLogin: "acme",
            accountType: "ORGANIZATION",
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
            _count: { repositories: 4 },
          },
        ],
      }),
    );

    const installations = await listInstallations();

    expect(requests).toHaveLength(1);
    expect(requests[0]!.url).toBe("/api/v1/installations");
    expect(requests[0]!.init?.method).toBe("GET");
    expect(requests[0]!.init?.credentials).toBe("include");
    expect(installations[0]!.accountLogin).toBe("acme");
    expect(installations[0]!._count?.repositories).toBe(4);
  });

  test("syncs an installation with POST", async () => {
    const requests = mockFetch(() =>
      jsonResponse(
        { success: true, message: "Installation sync queued", jobId: "job-1" },
        202,
      ),
    );

    const result = await syncInstallation("inst-1");

    expect(requests[0]!.url).toBe("/api/v1/installations/inst-1/sync");
    expect(requests[0]!.init?.method).toBe("POST");
    expect(requests[0]!.init?.body).toBeUndefined();
    expect(result.jobId).toBe("job-1");
  });

  test("starts the GitHub App installation flow", async () => {
    const requests = mockFetch(() =>
      jsonResponse({
        success: true,
        message: "GitHub App installation URL created",
        url: "https://github.com/apps/onedev/installations/new?state=signed",
      }),
    );

    const result = await startGithubInstallation();

    expect(requests[0]!.url).toBe("/api/v1/installations/github/install");
    expect(requests[0]!.init?.method).toBe("POST");
    expect(requests[0]!.init?.credentials).toBe("include");
    expect(result.url).toBe(
      "https://github.com/apps/onedev/installations/new?state=signed",
    );
  });

  test("gets a repository and returns the repository object", async () => {
    mockFetch(() =>
      jsonResponse({
        success: true,
        repository: { id: "repo-1", name: "api" },
      }),
    );

    const repository = await getRepository("repo-1");

    expect(repository.id).toBe("repo-1");
  });

  test("queues an index job with an optional commit SHA", async () => {
    const requests = mockFetch(() =>
      jsonResponse(
        { success: true, message: "Repository indexing queued", jobId: "job-2" },
        202,
      ),
    );

    await indexRepository("repo-1", "abcdef1");
    expect(requests[0]!.url).toBe("/api/v1/repositories/repo-1/index");
    expect(requests[0]!.init?.method).toBe("POST");
    expect(requests[0]!.init?.body).toBe(JSON.stringify({ commitSha: "abcdef1" }));

    await indexRepository("repo-1");
    expect(requests[1]!.init?.body).toBe("{}");
  });

  test("creates an analysis with commit SHA and custom prompt", async () => {
    const requests = mockFetch(() =>
      jsonResponse(
        {
          success: true,
          message: "Repository analysis queued",
          analysisId: "analysis-1",
          status: "QUEUED",
          jobId: "job-3",
        },
        202,
      ),
    );

    const result = await createRepositoryAnalysis("repo-1", {
      commitSha: "abcdef1",
      prompt: "Focus on auth boundaries",
    });

    expect(requests[0]!.url).toBe("/api/v1/repositories/repo-1/analyses");
    expect(requests[0]!.init?.method).toBe("POST");
    const headers = requests[0]!.init?.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(String(requests[0]!.init?.body))).toEqual({
      commitSha: "abcdef1",
      prompt: "Focus on auth boundaries",
    });
    expect(result.analysisId).toBe("analysis-1");
    expect(result.status).toBe("QUEUED");

    await createRepositoryAnalysis("repo-1", {
      prompt: "Explain the authentication flow",
    });
    expect(JSON.parse(String(requests[1]!.init?.body))).toEqual({
      prompt: "Explain the authentication flow",
    });
  });

  test("loads an analysis detail with findings and architecture", async () => {
    mockFetch(() =>
      jsonResponse({
        success: true,
        analysis: {
          id: "analysis-1",
          status: "COMPLETED",
          findings: [{ id: "finding-1" }],
          architectureJson: { components: ["api"] },
        },
      }),
    );

    const analysis = await getAnalysis("analysis-1");

    expect(analysis.status).toBe("COMPLETED");
    expect(analysis.findings).toHaveLength(1);
  });

  test("lists pull requests for a repository", async () => {
    const requests = mockFetch(() =>
      jsonResponse({
        success: true,
        pullRequests: [{ id: "pr-1", number: 7 }],
      }),
    );

    const pullRequests = await listRepositoryPullRequests("repo-1");

    expect(requests[0]!.url).toBe(
      "/api/v1/repositories/repo-1/pull-requests",
    );
    expect(pullRequests[0]!.number).toBe(7);
  });

  test("creates a pull request review with optional prompt", async () => {
    const requests = mockFetch(() =>
      jsonResponse(
        {
          success: true,
          message: "Pull request review queued",
          reviewId: "review-1",
          status: "QUEUED",
          jobId: "job-4",
        },
        202,
      ),
    );

    const result = await createPullRequestReview("pr-1", {
      prompt: "Check security",
    });

    expect(requests[0]!.url).toBe("/api/v1/pull-requests/pr-1/reviews");
    expect(JSON.parse(String(requests[0]!.init?.body))).toEqual({
      prompt: "Check security",
    });
    expect(result.reviewId).toBe("review-1");
  });

  test("posts a completed review to GitHub", async () => {
    const requests = mockFetch(() =>
      jsonResponse(
        {
          success: true,
          message: "Review posting queued",
          reviewId: "review-1",
          jobId: "job-5",
        },
        202,
      ),
    );

    const result = await postReviewToGithub("review-1");

    expect(requests[0]!.url).toBe("/api/v1/reviews/review-1/post-github");
    expect(requests[0]!.init?.method).toBe("POST");
    expect(result.jobId).toBe("job-5");
  });

  test("throws ApiError with status, message, and body details", async () => {
    mockFetch(() =>
      jsonResponse(
        {
          success: false,
          message: "Review already exists for this commit",
          reviewId: "review-existing",
          status: "COMPLETED",
        },
        409,
      ),
    );

    let caught: unknown;
    try {
      await createPullRequestReview("pr-1", {});
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    const apiError = caught as ApiError;
    expect(apiError.status).toBe(409);
    expect(apiError.message).toBe("Review already exists for this commit");
    expect(apiError.body?.reviewId).toBe("review-existing");
    expect(getErrorMessage(caught)).toBe(
      "Review already exists for this commit",
    );
  });

  test("falls back to a status message when the error body is not JSON", async () => {
    mockFetch(() => new Response("upstream exploded", { status: 502 }));

    let caught: unknown;
    try {
      await getRepository("repo-1");
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(502);
    expect((caught as ApiError).message).toBe(
      "Request failed with status 502",
    );
  });

  test("getErrorMessage handles unknown values", () => {
    expect(getErrorMessage("nope")).toBe("Something went wrong");
    expect(getErrorMessage(new Error("boom"))).toBe("boom");
  });
});
