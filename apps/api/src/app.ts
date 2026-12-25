import express from "express";
import type { NextFunction, Request, Response } from "express";
import { authHandler } from "auth";

export const app = express();

const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000";

app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", webOrigin);
  res.header("Access-Control-Allow-Credentials", "true");
  res.header("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }

  next();
});

// Better Auth must receive the raw request before body parsing.
app.use((req, res, next) => {
  if (req.path.startsWith("/api/auth")) {
    void authHandler(req, res);
    return;
  }
  next();
});

app.use(express.json());

app.get("/", (_req, res) => {
  res.json({
    name: "onedev-api",
    status: "ok",
  });
});

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
  });
});

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  const message =
    err instanceof Error ? err.message : "Internal server error";
  res.status(500).json({ error: message });
});
