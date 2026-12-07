import { AlertTriangle, Clock, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { MonthSwitcher } from "@/components/month-switcher";
import { Skeleton } from "@/components/ui/skeleton";
import { dueWarnings, monthSummary, totalsByCategory } from "@/lib/balance";
import { monthName } from "@/lib/dates";
import { getMonthData } from "@/lib/data/queries";
import { canWrite } from "@/lib/household";
import { formatEuro } from "@/lib/money";
import { periodParam } from "@/lib/period-param";
import { cn } from "@/lib/utils";
import { BillList } from "./bill-list";

export const metadata: Metadata = { title: "Overzicht" };

async function Overview({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const sp = await searchParams;
  const period = await periodParam(sp.m);
  const { ctx, today, bills, income, startBalance, openDue } = await getMonthData(period);
  const s = monthSummary(bills, income, startBalance);
  const warn = dueWarnings(openDue, today);
  const categories = totalsByCategory(bills);
  const maxCat = categories[0]?.cents ?? 0;
  const writable = canWrite(ctx.household.role);
  const pct = Math.round(s.paidRatio * 100);

  return (
    <div className="flex flex-col gap-3">
      <MonthSwitcher period={period} basePath="/" subtitle={ctx.household.name} />

      <section className="bg-hero text-hero-foreground rounded-3xl p-5">
        <p className="text-sm opacity-85">Over na alle facturen</p>
        <p
          className={cn(
            "font-display mt-1 text-[40px] leading-tight font-bold tracking-tight tabular-nums",
            s.remainingCents < 0 && "text-[#ffd2cc]",
          )}
        >
          {formatEuro(s.remainingCents)}
        </p>
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/20 pt-3 text-[13px]">
          {s.expectedEndCents !== null ? (
            <>
              <span className="opacity-85">Verwacht saldo eind {monthName(period)}</span>
              <span className="font-semibold tabular-nums">{formatEuro(s.expectedEndCents)}</span>
            </>
          ) : (
            <>
              <span className="opacity-85">Geen startsaldo ingevuld</span>
              <Link href={`/inkomsten?m=${period}`} className="font-semibold underline underline-offset-2">
                Invullen
              </Link>
            </>
          )}
        </div>
      </section>

      <section className="bg-card rounded-2xl border p-4">
        <div className="grid grid-cols-2 gap-3.5">
          <Link href={`/inkomsten?m=${period}`} className="-m-1 rounded-lg p-1 hover:bg-accent">
            <div className="text-muted-foreground text-xs">Inkomsten ›</div>
            <div className="text-income text-[17px] font-semibold tabular-nums">{formatEuro(s.incomeCents)}</div>
          </Link>
          <div>
            <div className="text-muted-foreground text-xs">Facturen totaal</div>
            <div className="text-[17px] font-semibold tabular-nums">{formatEuro(s.billsCents)}</div>
          </div>
          <div>
            <div className="text-muted-foreground text-xs">Al betaald</div>
            <div className="text-[17px] font-semibold tabular-nums">{formatEuro(s.paidCents)}</div>
          </div>
          <div>
            <div className="text-muted-foreground text-xs">Nog te betalen</div>
            <div className="text-[17px] font-semibold tabular-nums">{formatEuro(s.openCents)}</div>
          </div>
        </div>
        <div
          className="bg-muted mt-3.5 h-2 rounded-full"
          role="progressbar"
          aria-label="Deel betaald"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="bg-primary h-2 rounded-full transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-muted-foreground mt-2 text-xs">
          {s.paidCount} van {s.billCount} facturen betaald
        </p>
      </section>

      {warn.overdue.count > 0 || warn.soon.count > 0 ? (
        <section className="flex flex-col gap-2" aria-label="Waarschuwingen">
          {warn.overdue.count > 0 ? (
            <div className="bg-danger-soft text-danger-soft-foreground flex items-center gap-3 rounded-2xl px-3.5 py-3 text-sm">
              <AlertTriangle className="size-[18px] shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <b>
                  {warn.overdue.count} {warn.overdue.count === 1 ? "factuur" : "facturen"} te laat
                </b>{" "}
                · {warn.overdue.bills.slice(0, 2).map((b) => b.name).join(", ")}
                {warn.overdue.count > 2 ? " …" : ""}
              </span>
              <b className="tabular-nums">{formatEuro(warn.overdue.cents)}</b>
            </div>
          ) : null}
          {warn.soon.count > 0 ? (
            <div className="bg-warning-soft text-warning-soft-foreground flex items-center gap-3 rounded-2xl px-3.5 py-3 text-sm">
              <Clock className="size-[18px] shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <b>
                  {warn.soon.count} {warn.soon.count === 1 ? "factuur" : "facturen"}
                </b>{" "}
                binnen 7 dagen
              </span>
              <b className="tabular-nums">{formatEuro(warn.soon.cents)}</b>
            </div>
          ) : null}
        </section>
      ) : null}

      <BillList bills={bills} today={today} writable={writable} />

      {bills.length === 0 && writable ? (
        <Link
          href="/facturen/nieuw"
          className="text-primary flex h-13 items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-[#8FB8AF] text-[15px] font-semibold"
        >
          <Plus className="size-[18px]" aria-hidden="true" />
          Factuur toevoegen
        </Link>
      ) : null}

      {categories.length > 0 ? (
        <section className="bg-card rounded-2xl border p-4">
          <h2 className="mb-3 text-base font-semibold">Per categorie</h2>
          <ul className="flex flex-col gap-2.5">
            {categories.map((c) => (
              <li key={c.category}>
                <div className="flex justify-between text-sm">
                  <span>{c.category}</span>
                  <span className="font-semibold tabular-nums">{formatEuro(c.cents)}</span>
                </div>
                <div className="bg-muted mt-1 h-1.5 rounded-full">
                  <div
                    className="bg-primary/70 h-1.5 rounded-full"
                    style={{ width: `${maxCat ? Math.max(2, Math.round((c.cents / maxCat) * 100)) : 0}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="mx-auto my-3 h-8 w-48" />
      <Skeleton className="h-40 w-full rounded-3xl" />
      <Skeleton className="h-36 w-full rounded-2xl" />
      <Skeleton className="h-64 w-full rounded-2xl" />
    </div>
  );
}

export default function OverviewPage({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <Overview searchParams={searchParams} />
    </Suspense>
  );
}
