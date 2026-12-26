import { Router } from "express";
import { authentication } from "../middlewares/auth.middleware";
import { getRepository, indexRepository, listRepositories } from "../controllers/repository.controller";
import { createRepositoryAnalysis, listRepositoryAnalysis } from "../controllers/analysis.controller";

const router = Router();

router.get("/", authentication, listRepositories);
router.get("/:id", authentication, getRepository);
router.post("/:id/index", authentication, indexRepository);

router.get("/:id/analysis", authentication, listRepositoryAnalysis);
router.post("/:id/analysis", authentication, createRepositoryAnalysis);

export default router;