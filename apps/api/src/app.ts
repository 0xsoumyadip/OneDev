import express from "express";
import { errorMiddleware } from "./middlewares/error.middleware.ts";
import cors from "cors";
import installationsRoute from "./router/installations.routes.ts";
import { authHandler } from "auth";
import repositoryRouter from "./router/repository.route.ts";
import analysisRouter from "./router/analysis.route.ts";
import pullRequestRouter from "./router/pull-request.routes.ts";
import reviewRouter from "./router/review.routes.ts";

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: process.env.WEB_ORIGIN,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      credentials: true,
    }),
  );


  app.use((req, res, next) => {
    if (req.path.startsWith("/api/auth")) {
      void authHandler(req, res);
      return;
    }

    next();
  });

  app.use(express.json());
  
  app.use("/api/v1/installations", installationsRoute);
  app.use("/api/v1/repositories", repositoryRouter);
  app.use("/api/v1/analyses", analysisRouter);
  app.use("/api/v1/pull-requests", pullRequestRouter);
  app.use("/api/v1/reviews", reviewRouter);

  app.use((_req, res) => {
    res.status(404).json({ success: false, message: "Not found" });
  });

  app.use(errorMiddleware);

  return app;
}
