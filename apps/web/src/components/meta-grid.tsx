import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export interface MetaItem {
  label: string;
  value: ReactNode;
  mono?: boolean;
}

export function MetaGrid({
  items,
  className,
}: {
  items: MetaItem[];
  className?: string;
}) {
  return (
    <dl
      className={cn(
        "grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4",
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-[11px] font-medium text-muted-foreground">
            {item.label}
          </dt>
          <dd
            className={cn(
              "mt-1 truncate text-[13px] text-foreground",
              item.mono && "font-mono text-xs",
            )}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
