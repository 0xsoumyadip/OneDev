import { Router } from "express";
import { authentication } from "../middlewares/auth.middleware";
import { getRepository, indexRepository, listRepositories } from "../controllers/repository.controller";

const router = Router();

router.get("/", authentication, listRepositories);
router.get("/:id", authentication, getRepository);
router.post("/:id/index", authentication, indexRepository);

export default router;