"use client";

import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import {
  ArrowUp,
  Bot,
  ExternalLink,
  GitBranch,
  Loader2,
  MessageSquarePlus,
  Sparkles,
} from "lucide-react";

import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { usePoll } from "@/hooks/use-poll";
import {
  createRepositoryAnalysis,
  getAnalysis,
  getErrorMessage,
} from "@/lib/api";
import { formatRelativeTime, formatScore, formatSha } from "@/lib/format";
import { useToastStore } from "@/lib/store/toast-store";
import { isActiveStatus, type AnalysisStatus } from "@/lib/types";

const SHA_PATTERN = /^[0-9a-f]{7,64}$/i;
const PROMPT_MAX_LENGTH = 5000;

const SUGGESTIONS = [
  "Explain this repository's architecture and how the main pieces fit together.",
  "Find likely security issues, risky error handling, and unsafe data access.",
  "Suggest the highest-impact improvements for this codebase.",
  "Summarize what this repository does and list its key entry points.",
];

interface UserMessage {
  id: string;
  role: "user";
  content: string;
  commitSha: string | null;
  createdAt: string;
}

interface AssistantMessage {
  id: string;
  role: "assistant";
  analysisId: string;
  prompt: string;
  commitSha: string | null;
  status: AnalysisStatus;
  summary: string | null;
  score: number | null;
  findingCount: number;
  model: string | null;
  createdAt: string;
}

type ChatMessage = UserMessage | AssistantMessage;

function nextId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function RepositoryAnalysisChat({
  repositoryId,
  repositoryName,
  defaultBranch,
  onAnalysisQueued,
}: {
  repositoryId: string;
  repositoryName: string;
  defaultBranch: string;
  onAnalysisQueued?: () => void;
}) {
  const pushToast = useToastStore((state) => state.push);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [prompt, setPrompt] = useState("");
  const [commitSha, setCommitSha] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pollingRef = useRef(false);

  const hasPending = messages.some(
    (message) =>
      message.role === "assistant" && isActiveStatus(message.status),
  );

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
  }, [messages]);

  async function refreshPendingAnalyses() {
    if (pollingRef.current) return;

    const pending = messages.filter(
      (message): message is AssistantMessage =>
        message.role === "assistant" && isActiveStatus(message.status),
    );
    if (pending.length === 0) return;

    pollingRef.current = true;

    try {
      const updates = await Promise.allSettled(
        pending.map(async (message) => ({
          id: message.analysisId,
          analysis: await getAnalysis(message.analysisId),
        })),
      );

      let statusChanged = false;
      const byId = new Map<
        string,
        Extract<(typeof updates)[number], { status: "fulfilled" }>["value"]["analysis"]
      >();

      for (const update of updates) {
        if (update.status !== "fulfilled") continue;
        byId.set(update.value.id, update.value.analysis);
        const previous = pending.find(
          (message) => message.analysisId === update.value.id,
        );
        if (previous && previous.status !== update.value.analysis.status) {
          statusChanged = true;
        }
      }

      if (byId.size > 0) {
        setMessages((current) =>
          current.map((message) => {
            if (message.role !== "assistant") return message;
            const analysis = byId.get(message.analysisId);
            if (!analysis) return message;

            return {
              ...message,
              status: analysis.status,
              summary: analysis.summary,
              score: analysis.score,
              findingCount: analysis.findings?.length ?? 0,
              model: analysis.model,
            };
          }),
        );
      }

      if (statusChanged) {
        onAnalysisQueued?.();
      }
    } finally {
      pollingRef.current = false;
    }
  }

  usePoll(() => refreshPendingAnalyses(), hasPending, 1800);

  async function queueAnalysis(rawPrompt: string) {
    const sha = commitSha.trim();
    const trimmedPrompt = rawPrompt.trim();

    if (!trimmedPrompt) {
      setFormError("Write a question or task for the model.");
      return;
    }

    if (sha && !SHA_PATTERN.test(sha)) {
      setFormError(
        "Enter a commit SHA with 7–64 hexadecimal characters, or leave it blank.",
      );
      return;
    }

    if (trimmedPrompt.length > PROMPT_MAX_LENGTH) {
      setFormError(
        `Prompt must be ${PROMPT_MAX_LENGTH} characters or fewer.`,
      );
      return;
    }

    setFormError(null);
    setSubmitting(true);

    try {
      const result = await createRepositoryAnalysis(repositoryId, {
        commitSha: sha || undefined,
        prompt: trimmedPrompt,
      });
      const now = new Date().toISOString();

      setMessages((current) => [
        ...current,
        {
          id: nextId("user"),
          role: "user",
          content: trimmedPrompt,
          commitSha: sha || null,
          createdAt: now,
        },
        {
          id: nextId("assistant"),
          role: "assistant",
          analysisId: result.analysisId,
          prompt: trimmedPrompt,
          commitSha: sha || null,
          status: result.status,
          summary: null,
          score: null,
          findingCount: 0,
          model: null,
          createdAt: now,
        },
      ]);
      setPrompt("");
      onAnalysisQueued?.();
      pushToast({
        title: "Analysis queued",
        description:
          "The response will appear in this chat when the worker finishes.",
        variant: "success",
      });
    } catch (error) {
      const message = getErrorMessage(error);
      setFormError(message);
      pushToast({
        title: "Unable to queue analysis",
        description: message,
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void queueAnalysis(prompt);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      if (!submitting && prompt.trim()) {
        void queueAnalysis(prompt);
      }
    }
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b border-border/70 pb-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>
              <MessageSquarePlus className="size-4 text-primary" />
              Ask about this repository
            </CardTitle>
            <CardDescription>
              Chat with the worker about {repositoryName}. Questions and custom
              analysis tasks are queued and answered here.
            </CardDescription>
          </div>
          <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 text-[10px] font-medium text-primary sm:inline-flex">
            <Sparkles className="size-3" />
            AI worker
          </span>
        </div>
      </CardHeader>

      <div
        ref={scrollRef}
        className="flex h-[440px] flex-col gap-5 overflow-y-auto bg-black/10 px-4 py-5 sm:px-5"
      >
        {messages.length === 0 ? (
          <div className="m-auto flex w-full max-w-xl flex-col items-center gap-4 py-4 text-center">
            <span className="flex size-11 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10 text-primary shadow-[0_0_28px_-12px_var(--primary)]">
              <Bot className="size-5" />
            </span>
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                What do you want to know about {repositoryName}?
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                The worker sends your prompt with the repository&apos;s file
                tree, manifests, and source excerpts to the AI provider.
              </p>
            </div>
            <div className="grid w-full gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => void queueAnalysis(suggestion)}
                  disabled={submitting}
                  className="rounded-xl border border-border bg-card/70 px-3 py-2.5 text-left text-xs leading-relaxed text-muted-foreground transition-colors hover:border-primary/30 hover:bg-primary/[0.06] hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message) =>
            message.role === "user" ? (
              <UserChatMessage key={message.id} message={message} />
            ) : (
              <AssistantChatMessage
                key={message.id}
                message={message}
                defaultBranch={defaultBranch}
              />
            ),
          )
        )}
      </div>

      <div className="border-t border-border/70 bg-card/90 p-3 sm:p-4">
        <form onSubmit={handleSubmit} noValidate>
          <div className="rounded-2xl border border-input bg-black/30 p-2 transition-[border-color,box-shadow] focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-ring/20">
            <Textarea
              id="analysis-chat-prompt"
              name="prompt"
              value={prompt}
              onChange={(event) => {
                setPrompt(event.target.value);
                if (formError) setFormError(null);
              }}
              onKeyDown={handleKeyDown}
              placeholder={`Ask a question about ${repositoryName}, or describe the analysis you want…`}
              maxLength={PROMPT_MAX_LENGTH}
              rows={2}
              aria-label="Prompt"
              className="max-h-40 min-h-[56px] resize-none border-0 bg-transparent px-2 py-1.5 text-sm leading-relaxed shadow-none focus-visible:border-0 focus-visible:ring-0"
            />

            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <GitBranch className="size-3.5 shrink-0 text-muted-foreground" />
                <Input
                  id="analysis-chat-commit-sha"
                  name="commitSha"
                  value={commitSha}
                  onChange={(event) => {
                    setCommitSha(event.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder={`Latest on ${defaultBranch}`}
                  aria-label="Commit SHA (optional)"
                  className="h-7 w-44 border-transparent bg-secondary/60 px-2 font-mono text-[11px] shadow-none focus-visible:border-primary/40"
                  maxLength={64}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoComplete="off"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[10px] tabular-nums text-muted-foreground/70">
                  {prompt.length}/{PROMPT_MAX_LENGTH}
                </span>
                <Button
                  type="submit"
                  size="icon-sm"
                  className="rounded-full"
                  aria-label="Send prompt"
                  disabled={submitting || !prompt.trim()}
                >
                  {submitting ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <ArrowUp />
                  )}
                </Button>
              </div>
            </div>
          </div>

          {formError ? (
            <p className="mt-2 px-1 text-[11px] text-rose-300">{formError}</p>
          ) : (
            <p className="mt-2 px-1 text-[10px] leading-relaxed text-muted-foreground/70">
              Press Enter to send · Shift+Enter for a new line · Leave the
              commit blank to use the latest commit on {defaultBranch}.
            </p>
          )}
        </form>
      </div>
    </Card>
  );
}

function UserChatMessage({ message }: { message: UserMessage }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] space-y-1.5">
        <div className="rounded-2xl rounded-br-md border border-primary/25 bg-primary/[0.12] px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap text-foreground">
          {message.content}
        </div>
        <div className="flex items-center justify-end gap-2 px-1 text-[10px] text-muted-foreground/70">
          {message.commitSha ? (
            <span className="font-mono">
              {formatSha(message.commitSha, 8)}
            </span>
          ) : null}
          <span>{formatRelativeTime(message.createdAt)}</span>
        </div>
      </div>
    </div>
  );
}

function AssistantChatMessage({
  message,
  defaultBranch,
}: {
  message: AssistantMessage;
  defaultBranch: string;
}) {
  const active = isActiveStatus(message.status);

  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl border border-border bg-secondary text-primary">
        {active ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <Bot className="size-4" />
        )}
      </span>

      <div className="min-w-0 max-w-[88%] flex-1 space-y-2">
        <div className="rounded-2xl rounded-tl-md border border-border bg-card px-4 py-3 shadow-[0_8px_30px_-24px_rgba(0,0,0,0.9)]">
          {active ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <StatusBadge status={message.status} />
              <span>
                {message.status === "RUNNING"
                  ? "Reading the repository and generating an answer…"
                  : "Waiting for the worker to pick up this request…"}
              </span>
              {!message.commitSha ? (
                <span className="text-muted-foreground/60">
                  latest on {defaultBranch}
                </span>
              ) : null}
            </div>
          ) : message.status === "COMPLETED" ? (
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-zinc-200">
              {message.summary || "No response was returned."}
            </p>
          ) : message.status === "FAILED" ? (
            <p className="text-sm leading-relaxed text-rose-200">
              The worker could not complete this analysis. Open the run to
              inspect it and try again.
            </p>
          ) : (
            <p className="text-sm leading-relaxed text-muted-foreground">
              This analysis was cancelled.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[10px] text-muted-foreground/75">
          <StatusBadge status={message.status} />
          {message.status === "COMPLETED" && message.score !== null ? (
            <span>Score {formatScore(message.score)}</span>
          ) : null}
          {message.status === "COMPLETED" ? (
            <span>
              {message.findingCount}{" "}
              {message.findingCount === 1 ? "finding" : "findings"}
            </span>
          ) : null}
          {message.model ? <span>{message.model}</span> : null}
          <span>{formatRelativeTime(message.createdAt)}</span>
          <Link
            href={`/analyses/${message.analysisId}`}
            className="inline-flex items-center gap-1 text-primary transition-colors hover:text-primary/80"
          >
            Open run
            <ExternalLink className="size-2.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
