import { Router } from "express";
import { authentication } from "../middlewares/auth.middleware";
import {
  createPullRequestReview,
  getPullRequest,
  listPullRequestReviews,
} from "../controllers/pull-request.controller";

const router = Router();

router.get("/:id", authentication, getPullRequest);
router.get("/:id/reviews", authentication, listPullRequestReviews);
router.post("/:id/reviews", authentication, createPullRequestReview);

export default router;
