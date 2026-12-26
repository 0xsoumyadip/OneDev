import { Router } from "express";
import { authentication } from "../middlewares/auth.middleware";
import { getAnalysis } from "../controllers/analysis.controller";

const router = Router();

router.get("/analysis/:id", authentication, getAnalysis);

export default router;