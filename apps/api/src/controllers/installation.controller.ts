import prisma from "database";
import type { NextFunction, Request, Response } from "express";
import { enqueue } from "queue";
import { idParamSchema, JOB_NAMES } from "validation";

export async function listInstallations(req: Request, res: Response, next: NextFunction) {
    try {
        const userId = req.user.id;

        const installations = await prisma.githubInstallation.findMany({
            where: {
                userId
            },
            orderBy: {
                createdAt: "desc"
            },
            include: {
                _count: {
                    select: {
                        repositories: true
                    }
                }
            }
        });

        return res.status(200).json({
            success: true,
            message: "Fetched installations successfully.",
            installations
        });
    } catch (error) {
        console.error("List of installations error: ", error);
        next(error);
    }
}

export async function syncInstallation(req: Request, res: Response, next: NextFunction) {
    try {

        const { id } = idParamSchema.parse( req.params );

        if(!id){
            return res.status(400).json({
                success: false,
                message: "Invalid installation parsed data."
            })
        }

        const installation = await prisma.githubInstallation.findFirst({
            where: {
                id,
                userId: req.user.id
            },
            select: {
                id: true
            }
        });

        if(!installation) {
            return res.status(404).json({
                success: false,
                message: "No installation found"
            })
        }

        const jobId = await enqueue(JOB_NAMES.SYNC_INSTALLATION, {
            githubInstallationId: installation.id
        });

        return res.status(202).json({
            success: true,
            message: "Installation sync queued",
            jobId
        })
      
    } catch (error) {
        console.error("Sync installation error: ", error);
       next(error);
    }
}