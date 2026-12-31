import type { ReactNode } from "react";
import { duesStatusLabels, type DuesStatus } from "@greekdash/shared/dues";
import { cn } from "@/lib/utils";

const duesStatuses: Record<DuesStatus, { color: string; icon: ReactNode }> = {
  PAID: {
    color: "text-foreground",
    icon: (
      <>
        <circle cx="10" cy="10" r="9" fill="currentColor" />
        <path d="M5.8 10.3l2.9 2.9 5.6-6" fill="none" stroke="#fff" strokeWidth="2.2" />
      </>
    ),
  },
  OVERDUE: {
    color: "text-destructive",
    icon: (
      <>
        <rect x="1" y="1" width="18" height="18" rx="2" fill="currentColor" />
        <path d="M10 4.6v6.6M10 13.4v2.3" stroke="#fff" strokeWidth="2.4" />
      </>
    ),
  },
  PENDING: {
    color: "text-muted-foreground",
    icon: <circle cx="10" cy="10" r="7.9" fill="none" stroke="currentColor" strokeWidth="2.2" />,
  },
  WAIVED: {
    color: "text-muted-foreground",
    icon: (
      <>
        <circle cx="10" cy="10" r="7.9" fill="none" stroke="currentColor" strokeWidth="2.2" />
        <path d="M6 10h8" stroke="currentColor" strokeWidth="2.2" />
      </>
    ),
  },
};

export type { DuesStatus };

/** A dues status as an icon and a word, so it never depends on color alone. */
export function DuesStatusLabel({ status, className }: { status: DuesStatus; className?: string }) {
  const { color, icon } = duesStatuses[status];
  return (
    <span className={cn("inline-flex items-center gap-2 whitespace-nowrap align-middle font-bold", color, className)}>
      <svg aria-hidden="true" viewBox="0 0 20 20" className="size-5 shrink-0">
        {icon}
      </svg>
      {duesStatusLabels[status]}
    </span>
  );
}
