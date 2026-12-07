import type { DueKind } from "@/lib/due";
import { cn } from "@/lib/utils";

const STYLES: Record<DueKind, string> = {
  paid: "bg-success-soft text-success-soft-foreground",
  overdue: "bg-danger-soft text-danger-soft-foreground",
  today: "bg-danger-soft text-danger-soft-foreground",
  soon: "bg-warning-soft text-warning-soft-foreground",
  later: "bg-muted text-muted-foreground",
};

export function DueBadge({ kind, label, className }: { kind: DueKind; label: string; className?: string }) {
  return (
    <span className={cn("inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap", STYLES[kind], className)}>
      {label}
    </span>
  );
}
