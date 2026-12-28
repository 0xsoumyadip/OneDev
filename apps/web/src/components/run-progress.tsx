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
      ? "Queued for the worker"
      : currentIndex === 1
        ? `Worker is running this ${subject}`
        : `${subject.charAt(0).toUpperCase()}${subject.slice(1)} completed`;

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-secondary/50 text-info">
          {currentIndex === 1 ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <CircleDot className="size-4" />
          )}
        </span>
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-foreground">{title}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {currentIndex === 1
              ? `OneDev is reading the repository context and generating the ${subject}. The page refreshes automatically when results are ready.`
              : currentIndex === 0
                ? "The job is waiting in the worker queue. This page refreshes automatically once it starts."
                : "Results are ready."}
          </p>
          {startedAt ? (
            <p className="mt-1.5 text-[11px] text-muted-foreground/80">
              Started {formatDateTime(startedAt)}
            </p>
          ) : null}
        </div>
      </div>

      <ol className="mt-4 flex items-center gap-2">
        {steps.map((step, index) => {
          const done = index < currentIndex;
          const active = index === currentIndex;

          return (
            <li key={step} className="flex min-w-0 flex-1 items-center gap-2">
              <span
                className={cn(
                  "flex size-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-medium",
                  done
                    ? "border-success/25 bg-success/10 text-success"
                    : active
                      ? "border-info/30 bg-info/10 text-info"
                      : "border-border bg-secondary/40 text-muted-foreground/60",
                )}
              >
                {done ? <Check className="size-3" /> : index + 1}
              </span>
              <span
                className={cn(
                  "truncate text-xs",
                  active
                    ? "font-medium text-foreground"
                    : done
                      ? "text-muted-foreground"
                      : "text-muted-foreground/60",
                )}
              >
                {step}
              </span>
              {index < steps.length - 1 ? (
                <span
                  className={cn(
                    "h-px min-w-3 flex-1",
                    done ? "bg-success/25" : "bg-border",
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
