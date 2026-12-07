import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { addMonths, currentPeriod, periodLabel } from "@/lib/dates";

/** Vorige/volgende maand via ?m=YYYY-MM. */
export function MonthSwitcher({ period, basePath, subtitle }: { period: string; basePath: string; subtitle?: string }) {
  const href = (p: string) => (p === currentPeriod() ? basePath : `${basePath}?m=${p}`);
  const btn =
    "bg-card text-foreground hover:bg-accent flex size-11 shrink-0 items-center justify-center rounded-full border";
  return (
    <div className="flex items-center justify-between gap-2 py-2">
      <Link href={href(addMonths(period, -1))} aria-label="Vorige maand" className={btn} scroll={false}>
        <ChevronLeft className="size-5" />
      </Link>
      <div className="min-w-0 text-center">
        <h1 className="text-xl font-semibold">{periodLabel(period)}</h1>
        {subtitle ? <p className="text-muted-foreground text-xs">{subtitle}</p> : null}
      </div>
      <Link href={href(addMonths(period, 1))} aria-label="Volgende maand" className={btn} scroll={false}>
        <ChevronRight className="size-5" />
      </Link>
    </div>
  );
}
