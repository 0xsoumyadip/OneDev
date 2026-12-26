import { PgBoss, type SendOptions } from "pg-boss";
import { queueConfigs } from "./src/queueConfig";
import {
  JOB_NAMES,
  jobPayloadSchemas,
  type JobName,
  type JobPayloads,
} from "validation";

let boss: PgBoss | null = null;
let startPromise: Promise<PgBoss> | null = null;
let started: boolean = false;

function getDatabaseUrl() {
    const url = process.env.DATABASE_URL;
    if(!url) {
        throw new Error("DATABASE_URL IS NOT SET");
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
    console.error("Queue error: ", error);
  });

  boss = instance;

  startPromise = (async() => {
    await instance.start();
    for(const name of Object.values(JOB_NAMES)){
        await instance.createQueue(name, queueConfigs[name]);
    }

    started = true;
    return instance;
  })().catch((error) => {
    boss = null;
    startPromise = null;
    started = false;
    throw error;
  })

  return startPromise;
}

export async function enqueue<K extends JobName>(
  name: K,
  payload: JobPayloads[K],
  options?: SendOptions,
): Promise<string> {

  const validatePayload = jobPayloadSchemas[name].parse(payload);

  const instance = await startQueue();
  const jobId = await instance.send(name, validatePayload, options);

  if(!jobId) {
    throw new Error(`Job ${name} was not enqueued`)
  }

  return jobId;
}
export function getBoss(): PgBoss {
  if (!boss || !startPromise) {
    throw new Error("Queue has not been initialized. Call startQueue() first.");
  }

  return boss;
}

export async function stopQueue(): Promise<void> {
  const instance = boss;
  const start = startPromise;
  if (!instance || !start) return;

  boss = null;
  startPromise = null;
  started = false;

  await start;
  await instance.stop();
}
