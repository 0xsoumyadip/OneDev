import type { ComponentType, SVGProps } from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock3,
  GitMerge,
  GitPullRequest,
  Globe,
  Hourglass,
  Loader2,
  Lock,
  MessageSquare,
  ShieldAlert,
  XCircle,
} from "lucide-react";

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

interface BadgeStyle {
  label: string;
  className: string;
  icon: Icon;
}

const statusStyles: Record<AnalysisStatus | ReviewStatus, BadgeStyle> = {
  PENDING: {
    label: "Pending",
    className: "border-zinc-500/30 bg-zinc-500/10 text-zinc-300",
    icon: Clock3,
  },
  QUEUED: {
    label: "Queued",
    className: "border-amber-500/25 bg-amber-500/10 text-amber-300",
    icon: Hourglass,
  },
  RUNNING: {
    label: "Running",
    className: "border-sky-500/25 bg-sky-500/10 text-sky-300",
    icon: Loader2,
  },
  COMPLETED: {
    label: "Completed",
    className: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    icon: CheckCircle2,
  },
  FAILED: {
    label: "Failed",
    className: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    icon: XCircle,
  },
  CANCELLED: {
    label: "Cancelled",
    className: "border-zinc-500/30 bg-zinc-500/10 text-zinc-400",
    icon: Ban,
  },
};

export function StatusBadge({
  status,
  className,
}: {
  status: AnalysisStatus | ReviewStatus;
  className?: string;
}) {
  const style = statusStyles[status] ?? statusStyles.PENDING;
  const Icon = style.icon;

  return (
    <Badge className={cn(style.className, className)}>
      <Icon className={status === "RUNNING" ? "animate-spin" : undefined} />
      {style.label}
    </Badge>
  );
}

const severityStyles: Record<FindingSeverity, BadgeStyle> = {
  CRITICAL: {
    label: "Critical",
    className: "border-rose-500/40 bg-rose-500/15 text-rose-300",
    icon: ShieldAlert,
  },
  HIGH: {
    label: "High",
    className: "border-orange-500/35 bg-orange-500/10 text-orange-300",
    icon: AlertTriangle,
  },
  MEDIUM: {
    label: "Medium",
    className: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    icon: AlertTriangle,
  },
  LOW: {
    label: "Low",
    className: "border-sky-500/30 bg-sky-500/10 text-sky-300",
    icon: AlertTriangle,
  },
  INFO: {
    label: "Info",
    className: "border-zinc-500/30 bg-zinc-500/10 text-zinc-300",
    icon: MessageSquare,
  },
};

export function SeverityBadge({ severity }: { severity: FindingSeverity }) {
  const style = severityStyles[severity] ?? severityStyles.INFO;
  const Icon = style.icon;

  return (
    <Badge className={style.className}>
      <Icon />
      {style.label}
    </Badge>
  );
}

const recommendationStyles: Record<ReviewRecommendation, BadgeStyle> = {
  APPROVE: {
    label: "Approve",
    className: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    icon: CheckCircle2,
  },
  COMMENT: {
    label: "Comment",
    className: "border-sky-500/25 bg-sky-500/10 text-sky-300",
    icon: MessageSquare,
  },
  REQUEST_CHANGES: {
    label: "Request changes",
    className: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    icon: AlertTriangle,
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

  const style =
    recommendationStyles[recommendation] ?? recommendationStyles.COMMENT;
  const Icon = style.icon;

  return (
    <Badge className={style.className}>
      <Icon />
      {style.label}
    </Badge>
  );
}

export function VisibilityBadge({ visibility }: { visibility: Visibility }) {
  const isPrivate = visibility === "PRIVATE";
  const Icon = isPrivate ? Lock : Globe;

  return (
    <Badge
      variant="outline"
      className={isPrivate ? "text-amber-300/90" : "text-zinc-400"}
    >
      <Icon />
      {isPrivate ? "Private" : "Public"}
    </Badge>
  );
}

const pullRequestStateStyles: Record<PullRequestState, BadgeStyle> = {
  OPEN: {
    label: "Open",
    className: "border-emerald-500/25 bg-emerald-500/10 text-emerald-300",
    icon: GitPullRequest,
  },
  CLOSED: {
    label: "Closed",
    className: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    icon: XCircle,
  },
  MERGED: {
    label: "Merged",
    className: "border-violet-500/30 bg-violet-500/10 text-violet-300",
    icon: GitMerge,
  },
};

export function PullRequestStateBadge({ state }: { state: PullRequestState }) {
  const style = pullRequestStateStyles[state] ?? pullRequestStateStyles.OPEN;
  const Icon = style.icon;

  return (
    <Badge className={style.className}>
      <Icon />
      {style.label}
    </Badge>
  );
}

export function AccountTypeBadge({ accountType }: { accountType: GithubAccountType }) {
  return (
    <Badge variant="outline">
      {accountType === "ORGANIZATION" ? "Organization" : "User"}
    </Badge>
  );
}
