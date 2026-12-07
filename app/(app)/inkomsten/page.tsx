import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { MonthSwitcher } from "@/components/month-switcher";
import { Skeleton } from "@/components/ui/skeleton";
import { monthSummary } from "@/lib/balance";
import { formatDate, periodOf, periodRange, todayInBrussels } from "@/lib/dates";
import { getMonthData } from "@/lib/data/queries";
import { canWrite } from "@/lib/household";
import { centsToInput, formatEuro, toCents } from "@/lib/money";
import { periodParam } from "@/lib/period-param";
import { cn } from "@/lib/utils";
import { IncomeForm, StartBalanceForm } from "./income-form";

export const metadata: Metadata = { title: "Inkomsten" };

async function Income({ searchParams }: { searchParams: PageProps<"/inkomsten">["searchParams"] }) {
  const sp = await searchParams;
  const period = await periodParam(sp.m);
  const { ctx, bills, income, startBalance } = await getMonthData(period);
  const s = monthSummary(bills, income, startBalance);
  const writable = canWrite(ctx.household.role);
  const today = todayInBrussels();
  // standaarddatum: vandaag als die in de gekozen maand valt, anders de 1e
  const defaultDate = periodOf(today) === period ? today : periodRange(period).start;

  return (
    <div className="flex flex-col gap-3">
      <MonthSwitcher period={period} basePath="/inkomsten" subtitle="Inkomsten" />

      <section className="bg-hero text-hero-foreground rounded-3xl p-5">
        <p className="text-sm opacity-85">Inkomsten deze maand</p>
        <p className="font-display mt-1 text-[36px] leading-tight font-bold tracking-tight tabular-nums">
          {formatEuro(s.incomeCents)}
        </p>
        <p className="mt-1 text-[13px] opacity-85">
          Na facturen blijft er {formatEuro(s.remainingCents)} over
        </p>
      </section>

      <ul className="bg-card overflow-hidden rounded-2xl border">
        {income.length === 0 ? (
          <li className="text-muted-foreground p-5 text-center text-sm">Nog geen inkomsten deze maand.</li>
        ) : null}
        {income.map((i, idx) => (
          <li key={i.id} className={cn(idx > 0 && "border-t")}>
            <Link href={`/inkomsten/${i.id}`} className="hover:bg-accent/50 flex items-center gap-3 px-4 py-3.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">{i.description}</span>
                <span className="text-muted-foreground block text-xs">{formatDate(i.received_on)}</span>
              </span>
              <span className="text-income text-[15px] font-semibold tabular-nums">+ {formatEuro(toCents(i.amount))}</span>
            </Link>
          </li>
        ))}
      </ul>

      {writable ? (
        <section className="bg-card rounded-2xl border p-4">
          <h2 className="mb-3 text-base font-semibold">Inkomen toevoegen</h2>
          <IncomeForm writable initial={{ description: "", amount: "", received_on: defaultDate }} />
        </section>
      ) : null}

      <section className="bg-card rounded-2xl border p-4">
        <h2 className="mb-1 text-base font-semibold">Startsaldo</h2>
        <p className="text-muted-foreground mb-3 text-sm">
          Optioneel. Daarmee tonen we ook je verwachte saldo op het einde van de maand.
        </p>
        <StartBalanceForm
          key={`${period}-${startBalance ?? ""}`}
          period={period}
          writable={writable}
          value={startBalance === null ? "" : centsToInput(toCents(startBalance))}
        />
      </section>
    </div>
  );
}

export default function IncomePage({ searchParams }: PageProps<"/inkomsten">) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-3">
          <Skeleton className="mx-auto my-3 h-8 w-48" />
          <Skeleton className="h-32 w-full rounded-3xl" />
          <Skeleton className="h-48 w-full rounded-2xl" />
        </div>
      }
    >
      <Income searchParams={searchParams} />
    </Suspense>
  );
}
