import type { Request, Response, NextFunction } from "express";
import { auth, fromNodeHeaders } from "auth";
import { userInfo } from "node:os";

export async function authentication (req: Request, res: Response, next: NextFunction) {
    try {
        
        const session = await auth.api.getSession({
            headers: fromNodeHeaders(req.headers)
        });

        if(!session) {
            return res.status(400).json({
                success: false,
                message: "UNAUTHORIZED ACCESS!!"
            })
        }

        req.user = session.user;
        req.session = session.session;

        next();
    } catch (error) {
        console.error("Authentication error: ", error);
        next(error);
    }
}