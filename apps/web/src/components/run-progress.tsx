import { Check, CircleDot, Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/format";

const steps = ["Queued", "Running", "Completed"];

export function RunProgress({
  status,
  startedAt,
  subject = "analysis",
}: {
  status: string;
  startedAt?: string | null;
  subject?: string;
}) {
  const currentIndex =
    status === "RUNNING" ? 1 : status === "COMPLETED" ? 2 : 0;

  const title =
    currentIndex === 0
      ? `Queued for the worker`
      : currentIndex === 1
        ? `Worker is running this ${subject}`
        : `${subject.charAt(0).toUpperCase()}${subject.slice(1)} completed`;

  return (
    <div className="rounded-xl border border-sky-500/20 bg-sky-500/[0.04] p-5">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-sky-500/25 bg-sky-500/10 text-sky-300">
          {currentIndex === 1 ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <CircleDot className="size-4" />
          )}
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">{title}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {currentIndex === 1
              ? `OneDev is reading the repository context and generating the ${subject}. The page refreshes automatically when results are ready.`
              : currentIndex === 0
                ? `The job is waiting in the worker queue. This page refreshes automatically once it starts.`
                : `Results are ready.`}
          </p>
          {startedAt ? (
            <p className="mt-1.5 text-[11px] text-muted-foreground/80">
              Started {formatDateTime(startedAt)}
            </p>
          ) : null}
        </div>
      </div>

      <ol className="mt-5 flex items-center gap-2">
        {steps.map((step, index) => {
          const done = index < currentIndex;
          const active = index === currentIndex;

          return (
            <li key={step} className="flex min-w-0 flex-1 items-center gap-2">
              <span
                className={cn(
                  "flex size-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-medium",
                  done
                    ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                    : active
                      ? "border-sky-500/40 bg-sky-500/15 text-sky-300"
                      : "border-border bg-black/20 text-muted-foreground/60",
                )}
              >
                {done ? <Check className="size-3" /> : index + 1}
              </span>
              <span
                className={cn(
                  "truncate text-xs",
                  active
                    ? "font-medium text-sky-200"
                    : done
                      ? "text-emerald-200/80"
                      : "text-muted-foreground/70",
                )}
              >
                {step}
              </span>
              {index < steps.length - 1 ? (
                <span
                  className={cn(
                    "h-px min-w-3 flex-1",
                    done ? "bg-emerald-500/30" : "bg-border",
                  )}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
