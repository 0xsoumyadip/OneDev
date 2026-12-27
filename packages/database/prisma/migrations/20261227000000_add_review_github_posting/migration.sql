ALTER TABLE "pull_request_review" ADD COLUMN "githubReviewId" TEXT;
ALTER TABLE "pull_request_review" ADD COLUMN "postedToGithubAt" TIMESTAMP(3);
