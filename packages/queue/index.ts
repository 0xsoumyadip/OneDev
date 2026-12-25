import { fileURLToPath } from "node:url";
import {
  PgBoss,
  type ConstructorOptions,
  type Job as PgBossJob,
  type Queue,
  type SendOptions,
  type StopOptions,
  type WorkOptions,
} from "pg-boss";
import {
  JOB_NAMES,
  jobPayloadSchemas,
  type JobName,
  type JobPayloads,
} from "validation";

export { JOB_NAMES, jobPayloadSchemas };
export type { JobName, JobPayloads };

type QueueConfig = Omit<Queue, "name">;

// Per-job retry/expiry defaults (seconds).
export const queueConfigs: Record<JobName, QueueConfig> = {
  [JOB_NAMES.SYNC_INSTALLATION]: {
    retryLimit: 3,
    retryDelay: 5,
    retryBackoff: true,
    retryDelayMax: 300,
    expireInSeconds: 120,
    deleteAfterSeconds: 7 * 24 * 60 * 60,
  },
  [JOB_NAMES.INDEX_REPOSITORY]: {
    retryLimit: 3,
    retryDelay: 10,
    retryBackoff: true,
    retryDelayMax: 600,
    expireInSeconds: 10 * 60,
    deleteAfterSeconds: 7 * 24 * 60 * 60,
  },
  [JOB_NAMES.ANALYZE_REPOSITORY]: {
    retryLimit: 2,
    retryDelay: 15,
    retryBackoff: true,
    retryDelayMax: 600,
    expireInSeconds: 30 * 60,
    deleteAfterSeconds: 7 * 24 * 60 * 60,
  },
  [JOB_NAMES.REVIEW_PULL_REQUEST]: {
    retryLimit: 2,
    retryDelay: 15,
    retryBackoff: true,
    retryDelayMax: 600,
    expireInSeconds: 20 * 60,
    deleteAfterSeconds: 7 * 24 * 60 * 60,
  },
  [JOB_NAMES.POST_GITHUB_REVIEW]: {
    retryLimit: 3,
    retryDelay: 5,
    retryBackoff: true,
    retryDelayMax: 120,
    expireInSeconds: 120,
    deleteAfterSeconds: 7 * 24 * 60 * 60,
  },
};

// ---------------------------------------------------------------------------
// Queue client
// ---------------------------------------------------------------------------

export type QueueJob<T> = PgBossJob<T>;
export type JobHandler<K extends JobName> = (
  job: QueueJob<JobPayloads[K]>,
) => Promise<void>;

export interface JobQueueOptions extends Omit<ConstructorOptions, "connectionString"> {
  connectionString?: string;
  /** Create/update all known queues on start. Defaults to true. */
  autoCreateQueues?: boolean;
}

export interface EnqueueOptions extends SendOptions {}
export type WorkHandlerOptions = Omit<WorkOptions, "batchSize">;

function resolveDatabaseUrl(connectionString?: string): string {
  if (connectionString) {
    return connectionString;
  }

  if (!process.env.DATABASE_URL) {
    try {
      process.loadEnvFile(
        fileURLToPath(new URL("../database/.env", import.meta.url)),
      );
    } catch {
      // .env is optional; DATABASE_URL may be supplied by the process env.
    }
  }

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL environment variable is not set");
  }
  return url;
}

export class JobQueue {
  readonly boss: PgBoss;
  private readonly autoCreateQueues: boolean;
  private started = false;
  private starting?: Promise<void>;

  constructor(options: JobQueueOptions = {}) {
    const { connectionString, autoCreateQueues = true, ...rest } = options;
    this.autoCreateQueues = autoCreateQueues;
    this.boss = new PgBoss({
      ...rest,
      connectionString: resolveDatabaseUrl(connectionString),
    });
    this.boss.on("error", (error) => {
      console.error("[queue] pg-boss error:", error);
    });
  }

  async start(): Promise<this> {
    if (this.started) {
      return this;
    }
    if (this.starting) {
      await this.starting;
      return this;
    }

    this.starting = (async () => {
      await this.boss.start();

      if (this.autoCreateQueues) {
        for (const name of Object.values(JOB_NAMES)) {
          await this.boss.createQueue(name, queueConfigs[name]);
        }
      }

      this.started = true;
    })();

    try {
      await this.starting;
    } finally {
      this.starting = undefined;
    }

    return this;
  }

  async stop(options?: StopOptions): Promise<void> {
    if (!this.started) {
      return;
    }
    await this.boss.stop(options);
    this.started = false;
  }

  /**
   * Validate and enqueue a job. Payloads contain only entity IDs; workers load
   * the latest state from the database.
   */
  async enqueue<K extends JobName>(
    name: K,
    payload: JobPayloads[K],
    options?: EnqueueOptions,
  ): Promise<string> {
    await this.start();
    const parsed = jobPayloadSchemas[name].parse(payload) as JobPayloads[K];
    const jobId = await this.boss.send(name, parsed, options);

    if (!jobId) {
      throw new Error(`Job "${name}" was not enqueued`);
    }
    return jobId;
  }

  /**
   * Register a worker for a job type. The handler receives one validated job
   * payload and throws to trigger pg-boss retries.
   */
  async work<K extends JobName>(
    name: K,
    handler: JobHandler<K>,
    options: WorkHandlerOptions = {},
  ): Promise<string> {
    await this.start();

    return this.boss.work<JobPayloads[K]>(
      name,
      { ...options, batchSize: 1 },
      async (jobs) => {
        const job = jobs[0];
        if (!job) {
          return;
        }

        const payload = jobPayloadSchemas[name].parse(
          job.data,
        ) as JobPayloads[K];

        await handler({ ...job, data: payload });
      },
    );
  }
}

// ---------------------------------------------------------------------------
// Shared API/worker helpers
// ---------------------------------------------------------------------------

let sharedQueue: JobQueue | undefined;

export function getJobQueue(options?: JobQueueOptions): JobQueue {
  if (!sharedQueue) {
    sharedQueue = new JobQueue(options);
  }
  return sharedQueue;
}

export async function enqueueJob<K extends JobName>(
  name: K,
  payload: JobPayloads[K],
  options?: EnqueueOptions,
): Promise<string> {
  return getJobQueue().enqueue(name, payload, options);
}

export async function workJob<K extends JobName>(
  name: K,
  handler: JobHandler<K>,
  options?: WorkHandlerOptions,
): Promise<string> {
  return getJobQueue().work(name, handler, options);
}

export async function stopJobQueue(options?: StopOptions): Promise<void> {
  if (!sharedQueue) {
    return;
  }
  await sharedQueue.stop(options);
  sharedQueue = undefined;
}
