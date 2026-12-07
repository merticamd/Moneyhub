import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { MonthSwitcher } from "@/components/month-switcher";
import { Skeleton } from "@/components/ui/skeleton";
import { billDot, dayLabel, monthGrid, type DotKind } from "@/lib/calendar";
import { isValidIsoDate } from "@/lib/dates";
import { getMonthData } from "@/lib/data/queries";
import { canWrite } from "@/lib/household";
import { formatEuro, toCents } from "@/lib/money";
import { periodParam, stringParam } from "@/lib/period-param";
import { cn } from "@/lib/utils";
import { BillList } from "../bill-list";

export const metadata: Metadata = { title: "Kalender" };

const DOT: Record<DotKind, string> = {
  overdue: "bg-[#D92D20]",
  open: "bg-[#F79009]",
  paid: "bg-primary/45",
  income: "bg-[#12B76A]",
};
const LEGEND: [DotKind, string][] = [
  ["overdue", "te laat"],
  ["open", "open"],
  ["paid", "betaald"],
  ["income", "inkomen"],
];
const WEEKDAYS = ["ma", "di", "wo", "do", "vr", "za", "zo"];

async function Calendar({ searchParams }: { searchParams: PageProps<"/kalender">["searchParams"] }) {
  const sp = await searchParams;
  const period = await periodParam(sp.m);
  const { ctx, today, bills, income } = await getMonthData(period);
  const dRaw = stringParam(sp.d);
  const selected =
    isValidIsoDate(dRaw) && dRaw.startsWith(period) ? dRaw : today.startsWith(period) ? today : `${period}-01`;

  const dots = new Map<string, DotKind[]>();
  for (const b of bills) dots.set(b.due_date, [...(dots.get(b.due_date) ?? []), billDot(b, today)]);
  for (const i of income) dots.set(i.received_on, [...(dots.get(i.received_on) ?? []), "income"]);

  const dayBills = bills.filter((b) => b.due_date === selected);
  const dayIncome = income.filter((i) => i.received_on === selected);
  const dayTotal = dayBills.reduce((t, b) => t + toCents(b.amount), 0);
  const href = (d: string) => `/kalender?m=${period}&d=${d}`;

  return (
    <div className="flex flex-col gap-3">
      <MonthSwitcher period={period} basePath="/kalender" />
      <div className="bg-muted grid grid-cols-2 rounded-xl p-1">
        <Link href={`/?m=${period}`} className="text-muted-foreground flex h-10 items-center justify-center rounded-[9px] text-[15px] font-semibold">
          Lijst
        </Link>
        <span aria-current="page" className="bg-card flex h-10 items-center justify-center rounded-[9px] text-[15px] font-semibold shadow-xs">
          Kalender
        </span>
      </div>

      <section className="bg-card rounded-2xl border p-3">
        <div className="text-muted-foreground grid grid-cols-7 pb-1 text-center text-xs font-semibold">
          {WEEKDAYS.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-y-1">
          {monthGrid(period)
            .flat()
            .map(({ date, inMonth }) => {
              if (!inMonth) return <span key={date} aria-hidden="true" />;
              const ds = dots.get(date) ?? [];
              const isSel = date === selected;
              const isToday = date === today;
              return (
                <Link
                  key={date}
                  href={href(date)}
                  scroll={false}
                  aria-label={`${dayLabel(date)}${ds.length ? `, ${ds.length} item${ds.length > 1 ? "s" : ""}` : ""}`}
                  aria-current={isSel ? "date" : undefined}
                  className={cn(
                    "mx-auto flex h-12 w-11 flex-col items-center justify-center gap-1 rounded-xl text-sm tabular-nums",
                    isSel ? "bg-primary text-primary-foreground font-semibold" : "hover:bg-accent",
                    !isSel && isToday && "ring-primary font-semibold ring-[1.5px]",
                  )}
                >
                  <span>{Number(date.slice(8))}</span>
                  <span className="flex h-1.5 gap-0.5">
                    {ds.slice(0, 4).map((k, i) => (
                      <span key={i} className={cn("size-1.5 rounded-full", isSel && k === "paid" ? "bg-white/70" : DOT[k])} />
                    ))}
                  </span>
                </Link>
              );
            })}
        </div>
        <div className="text-muted-foreground mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 border-t pt-2.5 text-xs">
          {LEGEND.map(([k, label]) => (
            <span key={k} className="flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", DOT[k])} />
              {label}
            </span>
          ))}
        </div>
      </section>

      <div className="flex items-baseline justify-between px-1 pt-1">
        <h2 className="text-base font-semibold first-letter:uppercase">{dayLabel(selected)}</h2>
        {dayTotal > 0 ? <span className="text-muted-foreground text-sm tabular-nums">{formatEuro(dayTotal)}</span> : null}
      </div>

      {dayIncome.length > 0 ? (
        <ul className="bg-card overflow-hidden rounded-2xl border">
          {dayIncome.map((i, idx) => (
            <li key={i.id} className={cn(idx > 0 && "border-t")}>
              <Link href={`/inkomsten/${i.id}`} className="hover:bg-accent/50 flex items-center gap-3 px-4 py-3.5">
                <span className="size-2.5 shrink-0 rounded-full bg-[#12B76A]" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{i.description}</span>
                <span className="text-income text-[15px] font-semibold tabular-nums">+ {formatEuro(toCents(i.amount))}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      {dayBills.length > 0 || dayIncome.length === 0 ? (
        <BillList
          key={selected}
          bills={dayBills}
          today={today}
          writable={canWrite(ctx.household.role)}
          showFilters={false}
          emptyText="Niets op deze dag."
        />
      ) : null}
    </div>
  );
}

export default function CalendarPage({ searchParams }: PageProps<"/kalender">) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-3">
          <Skeleton className="mx-auto my-3 h-8 w-48" />
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-2xl" />
        </div>
      }
    >
      <Calendar searchParams={searchParams} />
    </Suspense>
  );
}
