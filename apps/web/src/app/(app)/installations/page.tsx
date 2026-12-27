"use client";

import { useEffect, useState } from "react";
import {
  Building2,
  FolderGit2,
  Loader2,
  PlugZap,
  Plus,
  RefreshCw,
  User,
} from "lucide-react";

import { EmptyState, ErrorPanel, ListSkeleton } from "@/components/feedback";
import { PageHeader } from "@/components/page-header";
import { AccountTypeBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAsyncResource } from "@/hooks/use-async-resource";
import {
  getErrorMessage,
  listInstallations,
  startGithubInstallation,
  syncInstallation,
} from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useToastStore } from "@/lib/store/toast-store";
import type { GithubInstallation } from "@/lib/types";

export default function InstallationsPage() {
  const { data, loading, error, reload } = useAsyncResource(
    () => listInstallations(),
    [],
  );
  const pushToast = useToastStore((state) => state.push);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const installed = params.get("installed");
    const setupError = params.get("error");

    if (!installed && !setupError) return;

    if (installed === "1") {
      pushToast({
        title: "GitHub App installed",
        description:
          "The installation was linked to your account and repository sync is queued.",
        variant: "success",
      });
    } else if (setupError) {
      pushToast({
        title: "GitHub App setup failed",
        description:
          setupError === "github_install"
            ? "OneDev could not complete the GitHub installation callback. Try installing again."
            : setupError,
        variant: "error",
      });
    }

    window.history.replaceState({}, "", window.location.pathname);
    void reload();
  }, [pushToast, reload]);

  async function handleInstall() {
    setInstalling(true);
    try {
      const { url } = await startGithubInstallation();
      window.location.assign(url);
    } catch (installError) {
      pushToast({
        title: "Unable to start GitHub install",
        description: getErrorMessage(installError),
        variant: "error",
      });
      setInstalling(false);
    }
  }

  async function handleSync(installation: GithubInstallation) {
    setSyncingId(installation.id);
    try {
      await syncInstallation(installation.id);
      pushToast({
        title: "Sync queued",
        description: `Repositories for @${installation.accountLogin} will refresh in the worker.`,
        variant: "success",
      });
    } catch (syncError) {
      pushToast({
        title: "Unable to queue sync",
        description: getErrorMessage(syncError),
        variant: "error",
      });
    } finally {
      setSyncingId(null);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Connections"
        title="GitHub installations"
        description="GitHub App installations linked to your account. Sync an installation to pull the latest repository metadata from GitHub."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void reload()}
              disabled={loading}
            >
              <RefreshCw className={loading ? "animate-spin" : undefined} />
              Refresh
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => void handleInstall()}
              disabled={installing}
            >
              {installing ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Plus />
              )}
              {installing ? "Opening GitHub…" : "Install GitHub App"}
            </Button>
          </>
        }
      />

      {error ? (
        <div className="mb-4">
          <ErrorPanel message={error} onRetry={() => void reload()} />
        </div>
      ) : null}

      {loading ? (
        <ListSkeleton rows={2} />
      ) : !data || data.length === 0 ? (
        <div className="space-y-4">
          <EmptyState
            icon={PlugZap}
            title="No GitHub installations yet"
            description="Install the OneDev GitHub App on your GitHub account or organization. After you approve access, GitHub redirects back to OneDev and repositories are synced automatically."
            action={
              <Button
                type="button"
                size="sm"
                onClick={() => void handleInstall()}
                disabled={installing}
              >
                {installing ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Plus />
                )}
                {installing ? "Opening GitHub…" : "Install GitHub App"}
              </Button>
            }
          />
          <Card>
            <CardHeader>
              <CardTitle>How installations connect</CardTitle>
              <CardDescription>
                OneDev uses a GitHub App rather than repository access tokens.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="grid gap-3 sm:grid-cols-3">
                {[
                  {
                    step: "01",
                    title: "Install the GitHub App",
                    body: "Choose the account or organization and the repositories OneDev can access.",
                  },
                  {
                    step: "02",
                    title: "Installation is linked",
                    body: "The GitHub App setup callback stores the installation against your OneDev user.",
                  },
                  {
                    step: "03",
                    title: "Sync repositories",
                    body: "Queue a sync to import repository names, branches, languages, and visibility.",
                  },
                ].map((item) => (
                  <li
                    key={item.step}
                    className="rounded-lg border border-border bg-black/20 p-4"
                  >
                    <span className="font-mono text-[11px] text-primary">
                      {item.step}
                    </span>
                    <p className="mt-2 text-sm font-medium text-foreground">
                      {item.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {item.body}
                    </p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="space-y-3">
          {data.map((installation) => {
            const isSyncing = syncingId === installation.id;
            const AccountIcon =
              installation.accountType === "ORGANIZATION" ? Building2 : User;

            return (
              <Card key={installation.id}>
                <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-border bg-black/30 text-muted-foreground">
                      <AccountIcon className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-sm font-semibold text-foreground">
                          {installation.accountLogin}
                        </h2>
                        <AccountTypeBadge
                          accountType={installation.accountType}
                        />
                      </div>
                      <p className="mt-1 font-mono text-xs text-muted-foreground">
                        Installation ID {installation.installationId}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                          <FolderGit2 className="size-3.5" />
                          {installation._count?.repositories ?? 0} repositories
                        </span>
                        <span>
                          Connected {formatDateTime(installation.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={syncingId !== null}
                    onClick={() => void handleSync(installation)}
                    className="shrink-0"
                  >
                    <RefreshCw
                      className={isSyncing ? "animate-spin" : undefined}
                    />
                    {isSyncing ? "Queueing…" : "Sync repositories"}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
