import { Router } from "express";
import { authentication } from "../middlewares/auth.middleware";
import {
  githubInstallCallback,
  listInstallations,
  startGithubInstall,
  syncInstallation,
} from "../controllers/installation.controller";

const router = Router();

router.get("/github/callback", githubInstallCallback);
router.post("/github/install", authentication, startGithubInstall);
router.get("/", authentication, listInstallations);
router.post("/:id/sync", authentication, syncInstallation);

export default router;