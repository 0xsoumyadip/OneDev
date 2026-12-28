import type { ComponentType, SVGProps } from "react";
import { Globe, Lock } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type {
  AnalysisStatus,
  FindingSeverity,
  GithubAccountType,
  PullRequestState,
  ReviewRecommendation,
  ReviewStatus,
  Visibility,
} from "@/lib/types";
import { cn } from "@/lib/utils";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

interface Tone {
  label: string;
  dot: string;
  text: string;
  bg: string;
}

const statusStyles: Record<AnalysisStatus | ReviewStatus, Tone> = {
  PENDING: {
    label: "Pending",
    dot: "bg-zinc-400",
    text: "text-zinc-300",
    bg: "bg-zinc-500/10",
  },
  QUEUED: {
    label: "Queued",
    dot: "bg-warning",
    text: "text-warning",
    bg: "bg-warning/10",
  },
  RUNNING: {
    label: "Running",
    dot: "bg-info animate-pulse",
    text: "text-info",
    bg: "bg-info/10",
  },
  COMPLETED: {
    label: "Completed",
    dot: "bg-success",
    text: "text-success",
    bg: "bg-success/10",
  },
  FAILED: {
    label: "Failed",
    dot: "bg-destructive",
    text: "text-destructive",
    bg: "bg-destructive/10",
  },
  CANCELLED: {
    label: "Cancelled",
    dot: "bg-zinc-500",
    text: "text-zinc-400",
    bg: "bg-zinc-500/10",
  },
};

function ToneBadge({
  tone,
  className,
}: {
  tone: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        tone.bg,
        tone.text,
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", tone.dot)} />
      {tone.label}
    </span>
  );
}

export function StatusBadge({
  status,
  className,
}: {
  status: AnalysisStatus | ReviewStatus;
  className?: string;
}) {
  const tone = statusStyles[status] ?? statusStyles.PENDING;
  return <ToneBadge tone={tone} className={className} />;
}

const severityStyles: Record<FindingSeverity, Tone> = {
  CRITICAL: {
    label: "Critical",
    dot: "bg-destructive",
    text: "text-destructive",
    bg: "bg-destructive/10",
  },
  HIGH: {
    label: "High",
    dot: "bg-orange-400",
    text: "text-orange-300",
    bg: "bg-orange-500/10",
  },
  MEDIUM: {
    label: "Medium",
    dot: "bg-warning",
    text: "text-warning",
    bg: "bg-warning/10",
  },
  LOW: {
    label: "Low",
    dot: "bg-info",
    text: "text-info",
    bg: "bg-info/10",
  },
  INFO: {
    label: "Info",
    dot: "bg-zinc-400",
    text: "text-zinc-300",
    bg: "bg-zinc-500/10",
  },
};

export function SeverityBadge({ severity }: { severity: FindingSeverity }) {
  const tone = severityStyles[severity] ?? severityStyles.INFO;
  return <ToneBadge tone={tone} />;
}

const recommendationStyles: Record<ReviewRecommendation, Tone> = {
  APPROVE: {
    label: "Approve",
    dot: "bg-success",
    text: "text-success",
    bg: "bg-success/10",
  },
  COMMENT: {
    label: "Comment",
    dot: "bg-info",
    text: "text-info",
    bg: "bg-info/10",
  },
  REQUEST_CHANGES: {
    label: "Request changes",
    dot: "bg-destructive",
    text: "text-destructive",
    bg: "bg-destructive/10",
  },
};

export function RecommendationBadge({
  recommendation,
}: {
  recommendation: ReviewRecommendation | null;
}) {
  if (!recommendation) {
    return <Badge variant="outline">No recommendation</Badge>;
  }

  const tone =
    recommendationStyles[recommendation] ?? recommendationStyles.COMMENT;
  return <ToneBadge tone={tone} />;
}

export function VisibilityBadge({ visibility }: { visibility: Visibility }) {
  const isPrivate = visibility === "PRIVATE";
  const Icon: Icon = isPrivate ? Lock : Globe;

  return (
    <Badge variant="outline" className="gap-1">
      <Icon />
      {isPrivate ? "Private" : "Public"}
    </Badge>
  );
}

const pullRequestStateStyles: Record<PullRequestState, Tone> = {
  OPEN: {
    label: "Open",
    dot: "bg-success",
    text: "text-success",
    bg: "bg-success/10",
  },
  CLOSED: {
    label: "Closed",
    dot: "bg-destructive",
    text: "text-destructive",
    bg: "bg-destructive/10",
  },
  MERGED: {
    label: "Merged",
    dot: "bg-merged",
    text: "text-merged",
    bg: "bg-merged/10",
  },
};

export function PullRequestStateBadge({ state }: { state: PullRequestState }) {
  const tone = pullRequestStateStyles[state] ?? pullRequestStateStyles.OPEN;
  return <ToneBadge tone={tone} />;
}

export function AccountTypeBadge({
  accountType,
}: {
  accountType: GithubAccountType;
}) {
  return (
    <Badge variant="outline">
      {accountType === "ORGANIZATION" ? "Organization" : "User"}
    </Badge>
  );
}
