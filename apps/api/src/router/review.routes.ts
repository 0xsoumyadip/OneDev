import { Router } from "express";
import { authentication } from "../middlewares/auth.middleware";
import {
  getReview,
  postReviewToGithub,
} from "../controllers/review.controller";

const router = Router();

router.get("/:id", authentication, getReview);
router.post("/:id/post-github", authentication, postReviewToGithub);

export default router;
