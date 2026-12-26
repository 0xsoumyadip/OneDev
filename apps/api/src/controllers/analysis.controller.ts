import prisma from "database";
import type { Request, Response, NextFunction } from "express";
import { enqueue } from "queue";
import { createRepositoryAnalysisBodySchema, idParamSchema, indexRepositoryBodySchema, JOB_NAMES } from "validation";

export async function listRepositoryAnalysis(req: Request, res: Response, next: NextFunction) {
    try {
        const { id } = idParamSchema.parse(req.params);

        const repo = await prisma.repository.findUnique({
            where: {
                id,
                userId: req.user.id
            }
        });

        if(!repo) {
            return res.status(404).json({
                success: false,
                message: "Repository not found"
            })
        }

        const analysis = await prisma.repositoryAnalysis.findMany({
            where: { id: repo.id },
            orderBy: { createdAt: "desc" },
            select: {
                id: true,
                status: true,
                commitSha: true,
                summary: true,
                score: true,
                model: true,
                promptVersion: true,
                startedAt: true,
                completedAt: true,
                createdAt: true,
                updatedAt: true,
                _count: { select: { findings: true }}
            }
        });

        return res.status(200).json({
            success: true,
            analysis
        });
    } catch (error) {
        console.error("Repository analysis error: ", error);
        next(error);
    }
}

export async function createRepositoryAnalysis(req: Request, res: Response, next: NextFunction) {
    try {
        const { id } = idParamSchema.parse(req.params);
        const { commitSha } = createRepositoryAnalysisBodySchema.parse(req.body);

        const repo = await prisma.repository.findUnique({
            where: {
                id,
                userId: req.user.id
            }
        });

        if(!repo) {
            return res.status(404).json({
                success: false,
                message: "Repository not found"
            })
        }

        const existing = await prisma.repositoryAnalysis.findUnique({
            where: {
                repoId_commitSha: {
                    repoId: repo.id,
                    commitSha
                }
            },
            select: {
                id: true,
                status: true
            }
        });

        if(existing) {
            return res.status(409).json({
                success: false,
                message: "Analysis already exists for this commit",
                analysisId: existing.id,
                status: existing.status
            })
        }

        const analysis = await prisma.repositoryAnalysis.create({
            data: {
                userId: req.user.id,
                repoId: repo.id,
                commitSha,
                status: "QUEUED"
            }
        });

        const jobId = await enqueue(JOB_NAMES.ANALYZE_REPOSITORY, {
            repositoryAnalysisId: analysis.id
        });

        if(!jobId) {
            await prisma.repositoryAnalysis.update({
                where: { id: analysis.id },
                data: { status: "FAILED" }
            });

            return res.status(400).json({
                success: false,
                message: "Repository analysis failed",
                analysisId: analysis.id,
                status: "FAILED"
            })
        }

        return res.status(202).json({
            success: true,
            message: "Repository analysis queued",
            analysisId: analysis.id,
            status: "QUEUED",
            jobId
        })
    } catch (error) {
        console.error("Create repository analysis error: ", error);
        next(error);
    }
} 

export async function getAnalysis(req: Request, res: Response, next: NextFunction) {
    try {
        const { id } = idParamSchema.parse(req.params);

        const analysis = await prisma.repositoryAnalysis.findFirst({
            where: {
                id,
                userId: req.user.id
            },
            include: {
                findings: {
                    orderBy: { createdAt: "desc" }
                },
                repository: {
                    select: {
                        id: true,
                        name: true,
                        url: true,
                        defaultBranch: true
                    }
                }
            }
        });

        if(!analysis) {
            return res.status(404).json({
                success: false,
                message: "Analysis not found"
            })
        }

        return res.status(200).json({
            success: true,
            analysis
        })
    } catch (error) {
        console.error("Get repository analysis: ", error);
        next(error);
    }
}