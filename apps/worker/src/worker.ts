import { work } from "queue";
import { JOB_NAMES } from "validation";
import { getWorkerConfig } from "./config";
import { analyzeRepository } from "./handlers/analyze-repository";
import { indexRepository } from "./handlers/index-repository";
import { postGithubReview } from "./handlers/post-github-review";
import { reviewPullRequest } from "./handlers/review-pull-request";
import { syncInstallation } from "./handlers/sync-installation";
import { withJobLogging } from "./utils/job-runner";

export async function registerWorkers(): Promise<string[]> {
  const { pollIntervalSeconds } = getWorkerConfig();

  return Promise.all([
    work(
      JOB_NAMES.SYNC_INSTALLATION,
      withJobLogging(JOB_NAMES.SYNC_INSTALLATION, async (job) => {
        await syncInstallation(job.data);
      }),
      { pollingIntervalSeconds: pollIntervalSeconds, localConcurrency: 2 },
    ),
    work(
      JOB_NAMES.INDEX_REPOSITORY,
      withJobLogging(JOB_NAMES.INDEX_REPOSITORY, async (job) => {
        await indexRepository(job.data);
      }),
      { pollingIntervalSeconds: pollIntervalSeconds, localConcurrency: 2 },
    ),
    work(
      JOB_NAMES.ANALYZE_REPOSITORY,
      withJobLogging(JOB_NAMES.ANALYZE_REPOSITORY, async (job) => {
        await analyzeRepository(job.data);
      }),
      { pollingIntervalSeconds: pollIntervalSeconds, localConcurrency: 1 },
    ),
    work(
      JOB_NAMES.REVIEW_PULL_REQUEST,
      withJobLogging(JOB_NAMES.REVIEW_PULL_REQUEST, async (job) => {
        await reviewPullRequest(job.data);
      }),
      { pollingIntervalSeconds: pollIntervalSeconds, localConcurrency: 1 },
    ),
    work(
      JOB_NAMES.POST_GITHUB_REVIEW,
      withJobLogging(JOB_NAMES.POST_GITHUB_REVIEW, async (job) => {
        await postGithubReview(job.data);
      }),
      { pollingIntervalSeconds: pollIntervalSeconds, localConcurrency: 2 },
    ),
  ]);
}
