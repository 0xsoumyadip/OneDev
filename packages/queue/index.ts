import {
  PgBoss,
  type Job as PgBossJob,
  type SendOptions,
  type WorkOptions,
} from "pg-boss";
import { queueConfigs } from "./src/queueConfig";
import {
  JOB_NAMES,
  jobPayloadSchemas,
  type JobName,
  type JobPayloads,
} from "validation";

let boss: PgBoss | null = null;
let startPromise: Promise<PgBoss> | null = null;
let started = false;

function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set");
  }

  return url;
}

export function startQueue(): Promise<PgBoss> {
  if (startPromise) {
    return startPromise;
  }

  const connectionString = getDatabaseUrl();
  const instance = new PgBoss(connectionString);

  instance.on("error", (error) => {
    console.error("Queue error:", error);
  });

  boss = instance;

  startPromise = (async () => {
    await instance.start();

    for (const name of Object.values(JOB_NAMES)) {
      await instance.createQueue(name, queueConfigs[name]);
    }

    started = true;
    return instance;
  })().catch((error) => {
    boss = null;
    startPromise = null;
    started = false;
    throw error;
  });

  return startPromise;
}

export async function enqueue<K extends JobName>(
  name: K,
  payload: JobPayloads[K],
  options?: SendOptions,
): Promise<string> {
  const parsed = jobPayloadSchemas[name].parse(payload) as JobPayloads[K];

  const instance = await startQueue();
  const jobId = await instance.send(name, parsed, options);

  if (!jobId) {
    throw new Error(`Job "${name}" was not enqueued`);
  }

  return jobId;
}

export function getBoss(): PgBoss {
  if (!boss || !started) {
    throw new Error("Queue has not been started. Call startQueue() first.");
  }

  return boss;
}

export async function stopQueue(): Promise<void> {
  const instance = boss;
  const start = startPromise;
  if (!instance || !start) {
    return;
  }

  boss = null;
  startPromise = null;
  started = false;

  await start;
  await instance.stop();
}

export type QueueJob<T> = PgBossJob<T>;

export type JobHandler<K extends JobName> = (
  job: QueueJob<JobPayloads[K]>,
) => Promise<void>;

export async function work<K extends JobName>(
  name: K,
  handler: JobHandler<K>,
  options?: Omit<WorkOptions, "batchSize">,
): Promise<string> {
  const instance = await startQueue();

  return instance.work<JobPayloads[K]>(
    name,
    {
      ...options,
      batchSize: 1,
    },
    async (jobs) => {
      const job = jobs[0];
      if (!job) {
        return;
      }

      // Runtime validation is done by Zod; the cast narrows the generic union
      // to the specific payload type for job name `K`.
      const parsed = jobPayloadSchemas[name].parse(job.data) as JobPayloads[K];

      await handler({
        ...job,
        data: parsed,
      });
    },
  );
}
