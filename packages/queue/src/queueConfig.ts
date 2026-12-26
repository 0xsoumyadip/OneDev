import { type JobName,  JOB_NAMES } from "validation";
import type { Queue } from "pg-boss";

type QueueConfig = Omit<Queue, "name">

export const queueConfigs: Record<JobName, QueueConfig> = {
  [JOB_NAMES.SYNC_INSTALLATION]: {
    retryLimit: 3,
    retryDelay: 5,
    retryBackoff: true,
    retryDelayMax: 120,
    expireInSeconds: 120,
    deleteAfterSeconds: 604800,
  },

  [JOB_NAMES.INDEX_REPOSITORY]: {
    retryLimit: 3,
    retryDelay: 10,
    retryBackoff: true,
    retryDelayMax: 300,
    expireInSeconds: 600,
    deleteAfterSeconds: 604800,
  },

  [JOB_NAMES.ANALYZE_REPOSITORY]: {
    retryLimit: 3,
    retryDelay: 10,
    retryBackoff: true,
    retryDelayMax: 600,
    expireInSeconds: 1800,
    deleteAfterSeconds: 604800,
  },

  [JOB_NAMES.REVIEW_PULL_REQUEST]: {
    retryLimit: 3,
    retryDelay: 10,
    retryBackoff: true,
    retryDelayMax: 600,
    expireInSeconds: 1800,
    deleteAfterSeconds: 604800,
  },

  [JOB_NAMES.POST_GITHUB_REVIEW]: {
    retryLimit: 3,
    retryDelay: 5,
    retryBackoff: true,
    retryDelayMax: 120,
    expireInSeconds: 300,
    deleteAfterSeconds: 604800,
  },
};