import prisma from "database";
import type { Request, Response, NextFunction } from "express";
import { enqueue } from "queue";
import { createRepositoryAnalysisBodySchema, idParamSchema, JOB_NAMES } from "validation";
import { fetchRepositoryDefaultBranchHeadSha } from "../services/github-app.service";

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

        const analyses = await prisma.repositoryAnalysis.findMany({
            where: { repoId: repo.id },
            orderBy: { createdAt: "desc" },
            select: {
                id: true,
                status: true,
                commitSha: true,
                prompt: true,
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
            analyses
        });
    } catch (error) {
        console.error("Repository analysis error: ", error);
        next(error);
    }
}

export async function createRepositoryAnalysis(req: Request, res: Response, next: NextFunction) {
    try {
        const { id } = idParamSchema.parse(req.params);
        const { commitSha, prompt } = createRepositoryAnalysisBodySchema.parse(req.body ?? {});

        const repo = await prisma.repository.findUnique({
            where: {
                id,
                userId: req.user.id
            },
            include: {
                githubInstallation: {
                    select: {
                        installationId: true
                    }
                }
            }
        });

        if(!repo) {
            return res.status(404).json({
                success: false,
                message: "Repository not found"
            })
        }

        let resolvedCommitSha = commitSha;

        if(!resolvedCommitSha) {
            try {
                resolvedCommitSha = await fetchRepositoryDefaultBranchHeadSha({
                    installationId: repo.githubInstallation.installationId,
                    repositoryUrl: repo.url,
                    branch: repo.defaultBranch
                });
            } catch (error) {
                console.error("Resolve repository head commit error: ", error);
                return res.status(502).json({
                    success: false,
                    message: "Unable to resolve the latest commit for the default branch"
                });
            }
        }

        const analysis = await prisma.repositoryAnalysis.create({
            data: {
                userId: req.user.id,
                repoId: repo.id,
                commitSha: resolvedCommitSha,
                prompt: prompt ?? null,
                status: "QUEUED"
            }
        });

        let jobId: string;
        try {
            jobId = await enqueue(JOB_NAMES.ANALYZE_REPOSITORY, {
                repositoryAnalysisId: analysis.id
            });
        } catch (error) {
            await prisma.repositoryAnalysis.update({
                where: { id: analysis.id },
                data: { status: "FAILED" }
            });

            throw error;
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
                    orderBy: { createdAt: "asc" }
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