-- Allow multiple analyses/reviews for the same commit (e.g. different prompts).
DROP INDEX "repository_analysis_repoId_commitSha_key";
DROP INDEX "pull_request_review_pullRequestId_headSha_key";

CREATE INDEX "repository_analysis_repoId_commitSha_idx" ON "repository_analysis"("repoId", "commitSha");
CREATE INDEX "pull_request_review_pullRequestId_headSha_idx" ON "pull_request_review"("pullRequestId", "headSha");
