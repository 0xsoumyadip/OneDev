import prisma from "database";
import type { NextFunction, Request, Response } from "express";
import { enqueue } from "queue";
import {
  githubInstallCallbackQuerySchema,
  idParamSchema,
  JOB_NAMES,
} from "validation";
import {
  createGithubInstallUrl,
  fetchGithubInstallation,
  verifyGithubInstallState,
} from "../services/github-app.service";

function installationsRedirect(params?: Record<string, string>): string {
  const webOrigin = (
    process.env.WEB_ORIGIN?.trim() || "http://localhost:3000"
  ).replace(/\/+$/, "");
  const query = params ? `?${new URLSearchParams(params).toString()}` : "";

  return `${webOrigin}/installations${query}`;
}

export async function startGithubInstall(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const url = await createGithubInstallUrl(req.user.id);

    return res.status(200).json({
      success: true,
      message: "GitHub App installation URL created",
      url,
    });
  } catch (error) {
    console.error("Start GitHub installation error: ", error);
    next(error);
  }
}

export async function githubInstallCallback(
  req: Request,
  res: Response,
) {
  try {
    const query = githubInstallCallbackQuerySchema.parse(req.query);
    let userId: string;
    let installation: Awaited<ReturnType<typeof fetchGithubInstallation>>;

    if (query.state) {
      userId = verifyGithubInstallState(query.state).userId;
      installation = await fetchGithubInstallation(query.installation_id);
    } else if (query.setup_action === "update") {
      // Updates started from GitHub's installation settings do not include state.
      installation = await fetchGithubInstallation(query.installation_id);
      const existing = await prisma.githubInstallation.findUnique({
        where: { installationId: installation.installationId },
        select: { userId: true },
      });

      if (!existing) {
        throw new Error(
          `No existing installation found for GitHub installation ${installation.installationId}`,
        );
      }

      userId = existing.userId;
    } else {
      throw new Error("Missing GitHub install state");
    }

    const saved = await prisma.githubInstallation.upsert({
      where: {
        installationId: installation.installationId,
      },
      create: {
        userId,
        installationId: installation.installationId,
        accountLogin: installation.accountLogin,
        accountType: installation.accountType,
      },
      update: {
        userId,
        accountLogin: installation.accountLogin,
        accountType: installation.accountType,
      },
    });

    await enqueue(JOB_NAMES.SYNC_INSTALLATION, {
      githubInstallationId: saved.id,
    });

    return res.redirect(installationsRedirect({ installed: "1" }));
  } catch (error) {
    console.error("GitHub installation callback error: ", error);
    return res.redirect(
      installationsRedirect({ error: "github_install" }),
    );
  }
}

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