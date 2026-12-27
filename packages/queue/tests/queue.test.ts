import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";
import { JOB_NAMES, ZodError } from "validation";
import { queueConfigs } from "../src/queueConfig";

const UUID = "11111111-1111-4111-8111-111111111111";
const DATABASE_URL = "postgres://user:password@localhost:5432/test";

const originalDatabaseUrl = process.env.DATABASE_URL;

let instances: MockPgBoss[] = [];
let startError: Error | null = null;

class MockPgBoss {
  connectionString: string;
  listeners = new Map<string, (error: unknown) => void>();

  on = mock((event: string, handler: (error: unknown) => void) => {
    this.listeners.set(event, handler);
    return this;
  });

  start = mock(async () => {
    if (startError) {
      throw startError;
    }
  });

  createQueue = mock(async (_name: string, _config?: Record<string, unknown>) => {});

  send = mock(
    async (
      _name: string,
      _data?: object | null,
      _options?: Record<string, unknown>,
    ): Promise<string | null> => "job-id",
  );

  work = mock(
    async (
      _name: string,
      _options: Record<string, unknown>,
      _handler: (jobs: any[]) => Promise<void>,
    ): Promise<string> => "worker-id",
  );

  stop = mock(async () => {});

  constructor(connectionString: string) {
    this.connectionString = connectionString;
    instances.push(this);
  }
}

mock.module("pg-boss", () => ({
  PgBoss: MockPgBoss,
}));

const queue = await import("../index");

beforeEach(() => {
  process.env.DATABASE_URL = DATABASE_URL;
  instances = [];
  startError = null;
});

afterEach(async () => {
  try {
    await queue.stopQueue();
  } catch {
    // A test may intentionally leave queue startup in a failed state.
  }
});

afterAll(() => {
  if (originalDatabaseUrl === undefined) {
    delete process.env.DATABASE_URL;
  } else {
    process.env.DATABASE_URL = originalDatabaseUrl;
  }
});

describe("queueConfigs", () => {
  it("defines a config for every job name", () => {
    expect(Object.keys(queueConfigs).sort()).toEqual(
      Object.values(JOB_NAMES).sort(),
    );
  });

  it("uses safe retry and expiry settings for every queue", () => {
    for (const name of Object.values(JOB_NAMES)) {
      const config = queueConfigs[name];

      expect(config.retryLimit).toBe(3);
      expect(config.retryDelay).toBeGreaterThan(0);
      expect(config.retryBackoff).toBe(true);
      expect(config.retryDelayMax).toBeGreaterThanOrEqual(
        config.retryDelay as number,
      );
      expect(config.expireInSeconds).toBeGreaterThan(0);
      expect(config.deleteAfterSeconds).toBeGreaterThan(0);
    }
  });

  it("keeps the expected expiry settings per job", () => {
    expect(queueConfigs[JOB_NAMES.SYNC_INSTALLATION].expireInSeconds).toBe(120);
    expect(queueConfigs[JOB_NAMES.INDEX_REPOSITORY].expireInSeconds).toBe(600);
    expect(queueConfigs[JOB_NAMES.ANALYZE_REPOSITORY].expireInSeconds).toBe(1800);
    expect(queueConfigs[JOB_NAMES.REVIEW_PULL_REQUEST].expireInSeconds).toBe(
      1800,
    );
    expect(queueConfigs[JOB_NAMES.POST_GITHUB_REVIEW].expireInSeconds).toBe(300);
  });
});

describe("startQueue", () => {
  it("throws when DATABASE_URL is not configured", () => {
    delete process.env.DATABASE_URL;

    expect(() => queue.startQueue()).toThrow("DATABASE_URL is not set");
    expect(instances).toHaveLength(0);
  });

  it("starts pg-boss, creates all queues with configs, and registers error logging", async () => {
    const consoleErrorSpy = spyOn(console, "error").mockImplementation(() => {});

    try {
      const boss = await queue.startQueue();
      const instance = instances[0];

      expect(instance).toBeDefined();
      expect(boss).toBe(instance as unknown as typeof boss);
      expect(instance!.connectionString).toBe(DATABASE_URL);
      expect(instance!.start).toHaveBeenCalledTimes(1);
      expect(instance!.createQueue).toHaveBeenCalledTimes(
        Object.values(JOB_NAMES).length,
      );

      for (const name of Object.values(JOB_NAMES)) {
        expect(instance!.createQueue).toHaveBeenCalledWith(
          name,
          queueConfigs[name],
        );
      }

      expect(instance!.on).toHaveBeenCalledWith("error", expect.any(Function));
      const errorHandler = instance!.listeners.get("error");
      const error = new Error("queue connection lost");
      errorHandler?.(error);
      expect(consoleErrorSpy).toHaveBeenCalledWith("Queue error:", error);
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it("is idempotent while startup is in progress and after startup", async () => {
    const [first, second] = await Promise.all([
      queue.startQueue(),
      queue.startQueue(),
    ]);
    const third = await queue.startQueue();

    expect(first).toBe(second);
    expect(third).toBe(first);
    expect(instances).toHaveLength(1);
    expect(instances[0]!.start).toHaveBeenCalledTimes(1);
    expect(instances[0]!.createQueue).toHaveBeenCalledTimes(
      Object.values(JOB_NAMES).length,
    );
  });

  it("resets state after startup failure so a retry can succeed", async () => {
    startError = new Error("database unavailable");

    await expect(queue.startQueue()).rejects.toThrow("database unavailable");
    expect(instances).toHaveLength(1);
    expect(() => queue.getBoss()).toThrow("Queue has not been started");

    startError = null;
    const boss = await queue.startQueue();

    expect(instances).toHaveLength(2);
    expect(queue.getBoss()).toBe(boss);
  });
});

describe("getBoss and stopQueue", () => {
  it("throws before startup and after shutdown", async () => {
    expect(() => queue.getBoss()).toThrow("Queue has not been started");

    const boss = await queue.startQueue();
    expect(queue.getBoss()).toBe(boss);

    await queue.stopQueue();
    expect(instances[0]!.stop).toHaveBeenCalledTimes(1);
    expect(() => queue.getBoss()).toThrow("Queue has not been started");
  });

  it("is a no-op when stopped before startup or stopped repeatedly", async () => {
    await queue.stopQueue();
    expect(instances).toHaveLength(0);

    await queue.startQueue();
    await queue.stopQueue();
    await queue.stopQueue();

    expect(instances).toHaveLength(1);
    expect(instances[0]!.stop).toHaveBeenCalledTimes(1);
  });
});

describe("enqueue", () => {
  it("validates the payload, starts lazily, sends the job, and returns its id", async () => {
    const jobId = await queue.enqueue(JOB_NAMES.SYNC_INSTALLATION, {
      githubInstallationId: UUID,
    });

    expect(jobId).toBe("job-id");
    expect(instances).toHaveLength(1);
    expect(instances[0]!.start).toHaveBeenCalledTimes(1);
    expect(instances[0]!.send).toHaveBeenCalledWith(
      JOB_NAMES.SYNC_INSTALLATION,
      { githubInstallationId: UUID },
      undefined,
    );
  });

  it("forwards send options", async () => {
    const options = { singletonKey: "sync-1" };

    await queue.enqueue(
      JOB_NAMES.INDEX_REPOSITORY,
      { repositoryId: UUID },
      options as any,
    );

    expect(instances[0]!.send).toHaveBeenCalledWith(
      JOB_NAMES.INDEX_REPOSITORY,
      { repositoryId: UUID },
      options,
    );
  });

  it("rejects invalid payloads before starting the queue", async () => {
    await expect(
      queue.enqueue(JOB_NAMES.SYNC_INSTALLATION, {
        githubInstallationId: "not-a-uuid",
      }),
    ).rejects.toBeInstanceOf(ZodError);

    expect(instances).toHaveLength(0);
  });

  it("throws when pg-boss does not return a job id", async () => {
    await queue.startQueue();
    instances[0]!.send.mockResolvedValueOnce(null);

    await expect(
      queue.enqueue(JOB_NAMES.ANALYZE_REPOSITORY, {
        repositoryAnalysisId: UUID,
      }),
    ).rejects.toThrow('Job "analyze-repository" was not enqueued');
  });

  it("propagates send failures", async () => {
    await queue.startQueue();
    instances[0]!.send.mockRejectedValueOnce(new Error("send failed"));

    await expect(
      queue.enqueue(JOB_NAMES.REVIEW_PULL_REQUEST, {
        pullRequestReviewId: UUID,
      }),
    ).rejects.toThrow("send failed");
  });
});

describe("work", () => {
  it("starts lazily, registers a single-job worker, parses payloads, and calls the handler", async () => {
    const handler = mock(async () => {});
    const job = {
      id: "job-1",
      name: JOB_NAMES.INDEX_REPOSITORY,
      data: { repositoryId: UUID, commitSha: "abcdef1234567890" },
    };

    const workerId = await queue.work(
      JOB_NAMES.INDEX_REPOSITORY,
      handler,
      { pollingIntervalSeconds: 1 } as any,
    );

    expect(workerId).toBe("worker-id");
    expect(instances).toHaveLength(1);

    const instance = instances[0]!;
    expect(instance.work).toHaveBeenCalledTimes(1);

    const call = instance.work.mock.calls[0]!;
    expect(call[0]).toBe(JOB_NAMES.INDEX_REPOSITORY);
    expect(call[1]).toEqual({
      pollingIntervalSeconds: 1,
      batchSize: 1,
    });

    const wrappedHandler = call[2] as (jobs: any[]) => Promise<void>;
    await wrappedHandler([job]);

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({
      ...job,
      data: { repositoryId: UUID, commitSha: "abcdef1234567890" },
    });
  });

  it("does nothing for an empty batch", async () => {
    const handler = mock(async () => {});

    await queue.work(JOB_NAMES.REVIEW_PULL_REQUEST, handler);

    const wrappedHandler = instances[0]!.work.mock.calls[0]![2] as (
      jobs: any[],
    ) => Promise<void>;
    await wrappedHandler([]);

    expect(handler).not.toHaveBeenCalled();
  });

  it("rejects invalid job payloads before invoking the handler", async () => {
    const handler = mock(async () => {});

    await queue.work(JOB_NAMES.POST_GITHUB_REVIEW, handler);

    const wrappedHandler = instances[0]!.work.mock.calls[0]![2] as (
      jobs: any[],
    ) => Promise<void>;

    await expect(
      wrappedHandler([{ id: "job-bad", data: { pullRequestReviewId: "bad" } }]),
    ).rejects.toBeInstanceOf(ZodError);
    expect(handler).not.toHaveBeenCalled();
  });

  it("propagates handler failures", async () => {
    const handler = mock(async () => {
      throw new Error("handler failed");
    });

    await queue.work(JOB_NAMES.ANALYZE_REPOSITORY, handler);

    const wrappedHandler = instances[0]!.work.mock.calls[0]![2] as (
      jobs: any[],
    ) => Promise<void>;

    await expect(
      wrappedHandler([
        { id: "job-1", data: { repositoryAnalysisId: UUID } },
      ]),
    ).rejects.toThrow("handler failed");
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
