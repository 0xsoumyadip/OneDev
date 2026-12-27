import { Router } from "express";
import { authentication } from "../middlewares/auth.middleware";
import { getRepository, indexRepository, listRepositories } from "../controllers/repository.controller";
import { createRepositoryAnalysis, listRepositoryAnalysis } from "../controllers/analysis.controller";
import { listRepositoryPullRequests } from "../controllers/pull-request.controller";

const router = Router();

router.get("/", authentication, listRepositories);
router.get("/:id/analyses", authentication, listRepositoryAnalysis);
router.post("/:id/analyses", authentication, createRepositoryAnalysis);
router.get("/:id/pull-requests", authentication, listRepositoryPullRequests);
router.get("/:id", authentication, getRepository);
router.post("/:id/index", authentication, indexRepository);

export default router;