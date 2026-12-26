import { Router } from "express";
import { authentication } from "../middlewares/auth.middleware";
import { listInstallations, syncInstallation } from "../controllers/installation.controller";

const router = Router();

router.get("/installation", authentication, listInstallations);
router.post("/installation/:id/sync", authentication, syncInstallation);

export default router;