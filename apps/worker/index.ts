import { stopQueue } from "queue";
import { loadWorkerEnv, validateWorkerEnv } from "./src/config";
import { logger } from "./src/logger";
import { registerWorkers } from "./src/worker";

loadWorkerEnv();

try {
  const config = validateWorkerEnv();
  await registerWorkers();

  logger.info("Worker started", {
    sarvamModel: config.sarvam.model,
    sarvamBaseUrl: config.sarvam.baseUrl,
    pollIntervalSeconds: config.worker.pollIntervalSeconds,
    cacheDir: config.worker.cacheDir,
  });
} catch (error) {
  logger.error("Worker failed to start", { error });
  await stopQueue().catch(() => {});
  process.exit(1);
}

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  logger.info("Worker shutting down", { signal });

  try {
    await stopQueue();
    logger.info("Worker stopped");
    process.exit(0);
  } catch (error) {
    logger.error("Worker shutdown failed", { error });
    process.exit(1);
  }
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
