import { Router } from "express";
import { authentication } from "../middlewares/auth.middleware";
import { listInstallations, syncInstallation } from "../controllers/installation.controller";

const router = Router();

router.get("/", authentication, listInstallations);
router.post("/:id/sync", authentication, syncInstallation);

export default router;