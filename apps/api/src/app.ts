import express from "express";
import { errorMiddleware } from "./middlewares/error.middleware";
import cors from "cors";

export function createApp() {
  const app = express();

  app.use(express.json());
  app.use(cors({
    origin: process.env.WEB_ORIGIN,
    methods: ["GET", "POST", "PUT", "UPDATE", "DELETE"],
    credentials: true
  }));

  app.use(errorMiddleware);

  return app;
}
