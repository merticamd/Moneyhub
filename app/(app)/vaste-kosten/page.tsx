import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { getTemplates } from "@/lib/data/recurring";
import { formatDate, todayInBrussels } from "@/lib/dates";
import { canWrite } from "@/lib/household";
import { formatEuro, toCents } from "@/lib/money";
import { FREQUENCY_LABELS, FREQUENCY_SHORT, monthlyEquivalentCents, nextDueDate } from "@/lib/recurring";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Vaste kosten" };

function endLabel(end: string | null) {
  if (!end) return null;
  const [y, m] = end.split("-");
  return `tot ${m}/${y}`;
}

async function Recurring() {
  const { ctx, bills, income } = await getTemplates();
  const today = todayInBrussels();
  const writable = canWrite(ctx.household.role);
  const activeBills = bills.filter((b) => b.active);
  const perMonth = activeBills.reduce((t, b) => t + monthlyEquivalentCents(b.amount, b.frequency), 0);
  const incomePerMonth = income.filter((i) => i.active).reduce((t, i) => t + monthlyEquivalentCents(i.amount, i.frequency), 0);

  return (
    <div className="flex flex-col gap-3">
      <section className="bg-hero text-hero-foreground rounded-3xl p-5">
        <p className="text-sm opacity-85">Vertrekt elke maand</p>
        <p className="font-display mt-1 text-[38px] leading-tight font-bold tracking-tight tabular-nums">{formatEuro(perMonth)}</p>
        <p className="mt-1.5 text-[13px] opacity-85">
          Kwartaal- en jaarkosten omgerekend naar per maand · {activeBills.length} actief
        </p>
        {incomePerMonth > 0 ? (
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/20 pt-3 text-[13px]">
            <span className="opacity-85">Na vast inkomen blijft er elke maand</span>
            <span className="font-semibold tabular-nums">{formatEuro(incomePerMonth - perMonth)}</span>
          </div>
        ) : null}
      </section>

      {bills.length === 0 ? (
        <p className="bg-card text-muted-foreground rounded-2xl border p-6 text-center text-sm">
          Nog geen vaste kosten. Vink “Terugkerende kost” aan bij een factuur, of voeg er hieronder een toe.
        </p>
      ) : (
        <ul className="bg-card overflow-hidden rounded-2xl border">
          {bills.map((b, i) => {
            const next = nextDueDate(b, today);
            const sub = b.active
              ? [
                  FREQUENCY_LABELS[b.frequency].toLowerCase(),
                  next ? `volgende ${formatDate(next)}` : "afgelopen",
                  endLabel(b.end_period),
                  b.amount_is_estimate ? "geschat" : null,
                  b.via_visa ? "Visa" : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : "Gestopt";
            return (
              <li key={b.id} className={cn(i > 0 && "border-t")}>
                <Link
                  href={`/vaste-kosten/${b.id}`}
                  className={cn("hover:bg-accent/50 flex items-center gap-3 px-3.5 py-3.5", !b.active && "opacity-55")}
                >
                  <span className="bg-secondary text-secondary-foreground flex size-10 shrink-0 items-center justify-center rounded-xl text-[13px] font-bold">
                    {FREQUENCY_SHORT[b.frequency]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{b.name}</span>
                    <span className="text-muted-foreground mt-0.5 line-clamp-2 block text-xs">{sub}</span>
                  </span>
                  <span className="text-right">
                    <span className="block text-[15px] font-semibold tabular-nums">
                      {b.amount_is_estimate ? "± " : ""}
                      {formatEuro(toCents(b.amount))}
                    </span>
                    <span className="text-muted-foreground mt-0.5 block text-xs tabular-nums">
                      {b.frequency === "monthly" ? "per maand" : `${formatEuro(monthlyEquivalentCents(b.amount, b.frequency))} / maand`}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {writable ? (
        <Link
          href="/facturen/nieuw?vast=1"
          className="text-primary flex h-13 items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-[#8FB8AF] text-[15px] font-semibold"
        >
          <Plus className="size-[18px]" aria-hidden="true" />
          Vaste kost toevoegen
        </Link>
      ) : null}

      <h2 className="px-1 pt-3 text-base font-semibold">Vast inkomen</h2>
      {income.length === 0 ? (
        <p className="bg-card text-muted-foreground rounded-2xl border p-5 text-center text-sm">
          Nog geen vast inkomen. Vink “Elke maand terugkerend” aan bij{" "}
          <Link href="/inkomsten" className="text-primary font-semibold">
            Inkomsten
          </Link>
          .
        </p>
      ) : (
        <ul className="bg-card overflow-hidden rounded-2xl border">
          {income.map((r, i) => {
            const next = nextDueDate(r, today);
            return (
              <li key={r.id} className={cn(i > 0 && "border-t")}>
                <Link
                  href={`/vaste-kosten/inkomen/${r.id}`}
                  className={cn("hover:bg-accent/50 flex items-center gap-3 px-3.5 py-3.5", !r.active && "opacity-55")}
                >
                  <span className="bg-success-soft text-success-soft-foreground flex size-10 shrink-0 items-center justify-center rounded-xl text-[13px] font-bold">
                    {FREQUENCY_SHORT[r.frequency]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">{r.description}</span>
                    <span className="text-muted-foreground mt-0.5 line-clamp-2 block text-xs">
                      {r.active
                        ? [FREQUENCY_LABELS[r.frequency].toLowerCase(), next ? `volgende ${formatDate(next)}` : "afgelopen", endLabel(r.end_period)]
                            .filter(Boolean)
                            .join(" · ")
                        : "Gestopt"}
                    </span>
                  </span>
                  <span className="text-income text-[15px] font-semibold tabular-nums">+ {formatEuro(toCents(r.amount))}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function RecurringPage() {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="pt-2 text-2xl font-semibold">Vaste kosten</h1>
      <Suspense
        fallback={
          <div className="flex flex-col gap-3">
            <Skeleton className="h-36 w-full rounded-3xl" />
            <Skeleton className="h-80 w-full rounded-2xl" />
          </div>
        }
      >
        <Recurring />
      </Suspense>
    </div>
  );
}
