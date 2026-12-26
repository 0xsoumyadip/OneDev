import type { Request, Response, NextFunction } from "express";
import { auth, fromNodeHeaders } from "auth";

export async function authentication(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session) {
      res.status(401).json({
        success: false,
        error: "UNAUTHORIZED ACCESS!!",
      });
      return;
    }

    req.user = session.user;
    req.session = session.session;

    next();
  } catch (error) {
    console.error("Authentication error: ", error);
    next(error);
  }
}
