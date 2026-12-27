import type { ReactNode } from "react";

export interface MetaItem {
  label: string;
  value: ReactNode;
  mono?: boolean;
}

export function MetaGrid({
  items,
  className = "",
}: {
  items: MetaItem[];
  className?: string;
}) {
  return (
    <dl
      className={`grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4 ${className}`}
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-[10px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
            {item.label}
          </dt>
          <dd
            className={`mt-1 truncate text-sm text-zinc-200 ${
              item.mono ? "font-mono text-xs" : ""
            }`}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
