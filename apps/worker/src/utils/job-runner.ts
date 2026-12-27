import type { JobHandler } from "queue";
import type { JobName } from "validation";
import { logger } from "../logger";

export function withJobLogging<K extends JobName>(
  name: K,
  handler: JobHandler<K>,
): JobHandler<K> {
  return async (job) => {
    const startedAt = Date.now();
    const baseFields = {
      jobId: job.id,
      jobName: name,
      attempt: job.retryCount + 1,
    };

    logger.info("Job started", baseFields);

    try {
      await handler(job);
      logger.info("Job completed", {
        ...baseFields,
        durationMs: Date.now() - startedAt,
      });
    } catch (error) {
      logger.error("Job failed", {
        ...baseFields,
        durationMs: Date.now() - startedAt,
        error,
      });
      throw error;
    }
  };
}
