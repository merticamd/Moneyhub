"use client";

import { Check, CreditCard, Plus, Repeat, Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";

import { DueBadge } from "@/components/due-badge";
import { formatDate } from "@/lib/dates";
import { dueStatus } from "@/lib/due";
import { formatEuro, toCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { setBillPaid } from "./facturen/actions";

type Bill = {
  id: string;
  name: string;
  amount: number;
  amount_is_estimate: boolean;
  due_date: string;
  category: string;
  status: "open" | "paid";
  via_visa: boolean;
  recurring_id: string | null;
};

const FILTERS = [
  { key: "all", label: "Alles" },
  { key: "open", label: "Open" },
  { key: "paid", label: "Betaald" },
  { key: "visa", label: "Visa" },
] as const;
type Filter = (typeof FILTERS)[number]["key"];

export function BillList({
  bills,
  today,
  writable,
  showFilters = true,
  emptyText = "Nog geen facturen deze maand.",
}: {
  bills: Bill[];
  today: string;
  writable: boolean;
  showFilters?: boolean;
  emptyText?: string;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(bills, (state, change: { id: string; paid: boolean }) =>
    state.map((b) => (b.id === change.id ? { ...b, status: change.paid ? ("paid" as const) : ("open" as const) } : b)),
  );

  const visible = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase("nl-BE");
    return optimistic.filter(
      (b) =>
        (filter === "all" || (filter === "visa" ? b.via_visa : b.status === filter)) &&
        (!needle || b.name.toLocaleLowerCase("nl-BE").includes(needle) || b.category.toLocaleLowerCase("nl-BE").includes(needle)),
    );
  }, [optimistic, filter, q]);

  function toggle(bill: Bill, paid: boolean, withUndo = true) {
    startTransition(async () => {
      setOptimistic({ id: bill.id, paid });
      const res = await setBillPaid(bill.id, paid);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (withUndo) {
        toast(paid ? `${bill.name} betaald` : `${bill.name} terug open`, {
          action: { label: "Ongedaan maken", onClick: () => toggle(bill, !paid, false) },
          duration: 6000,
        });
      }
    });
  }

  const visa = useMemo(() => {
    const list = optimistic.filter((b) => b.via_visa);
    const total = list.reduce((t, b) => t + toCents(b.amount), 0);
    const open = list.filter((b) => b.status === "open").reduce((t, b) => t + toCents(b.amount), 0);
    return { count: list.length, total, open };
  }, [optimistic]);

  if (bills.length === 0) {
    return (
      <section className="bg-card text-muted-foreground rounded-2xl border p-6 text-center text-sm">{emptyText}</section>
    );
  }

  return (
    <section className="flex flex-col gap-2" aria-label="Facturen">
      {showFilters ? (
      <div className="flex items-center justify-between gap-2 pt-2">
        <h2 className="text-base font-semibold">Facturen</h2>
        <div role="tablist" aria-label="Filter" className="bg-muted flex rounded-xl p-1">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                "h-9 rounded-lg px-3 text-[13px] font-semibold",
                filter === f.key ? "bg-card text-foreground shadow-xs" : "text-muted-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      ) : null}
      {showFilters && filter === "visa" ? (
        <div className="bg-card flex items-center gap-3 rounded-2xl border p-4">
          <span className="bg-secondary text-secondary-foreground flex size-11 shrink-0 items-center justify-center rounded-xl">
            <CreditCard className="size-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="text-muted-foreground block text-xs">Visa-kosten deze maand</span>
            <span className="font-display block text-2xl font-bold tabular-nums">{formatEuro(visa.total)}</span>
            <span className="text-muted-foreground block text-xs">
              {visa.count === 1 ? "1 kost" : `${visa.count} kosten`}
              {visa.open > 0 ? ` · nog open ${formatEuro(visa.open)}` : ""}
            </span>
          </span>
          {writable ? (
            <Link
              href="/facturen/nieuw?visa=1"
              aria-label="Visa-kost toevoegen"
              className="text-primary hover:bg-accent flex size-11 shrink-0 items-center justify-center rounded-xl"
            >
              <Plus className="size-5" />
            </Link>
          ) : null}
        </div>
      ) : null}
      {showFilters && bills.length > 5 ? (
        <label className="bg-card flex h-11 items-center gap-2 rounded-xl border-[1.5px] border-input px-3">
          <Search className="text-muted-foreground size-4" aria-hidden="true" />
          <span className="sr-only">Zoeken</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Zoek op naam of categorie"
            className="min-w-0 flex-1 bg-transparent text-base outline-none"
          />
        </label>
      ) : null}

      <ul className="bg-card overflow-hidden rounded-2xl border">
        {visible.length === 0 ? (
          <li className="text-muted-foreground p-5 text-center text-sm">
            {filter === "visa" ? "Nog geen Visa-kosten deze maand. Vink “Betaald met Visa” aan bij een kost." : "Geen facturen gevonden."}
          </li>
        ) : null}
        {visible.map((b, i) => {
          const st = dueStatus(b, today);
          const paid = b.status === "paid";
          return (
            <li key={b.id} className={cn("flex items-center gap-1 pr-3.5", i > 0 && "border-t")}>
              <button
                type="button"
                onClick={() => toggle(b, !paid)}
                disabled={!writable}
                aria-pressed={paid}
                aria-label={paid ? `${b.name} terug op open zetten` : `${b.name} als betaald markeren`}
                className="flex size-12 shrink-0 items-center justify-center disabled:opacity-60"
              >
                <span
                  className={cn(
                    "flex size-6 items-center justify-center rounded-lg border-2 transition-colors",
                    paid ? "bg-primary border-primary text-primary-foreground" : "border-[#9FB2AC] dark:border-[#4A5E58]",
                  )}
                >
                  {paid ? <Check className="size-3.5" strokeWidth={3} aria-hidden="true" /> : null}
                </span>
              </button>
              <Link href={`/facturen/${b.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-3.5">
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-[15px] font-semibold", paid && "text-muted-foreground line-through")}>
                    {b.name}
                  </span>
                  <span className="text-muted-foreground flex items-center gap-1 truncate text-xs">
                    {b.recurring_id ? <Repeat className="size-3 shrink-0" aria-label="Vaste kost" /> : null}
                    {b.via_visa ? (
                      <span className="bg-secondary text-secondary-foreground rounded px-1 text-[10px] font-bold">VISA</span>
                    ) : null}
                    <span className="truncate">
                      {formatDate(b.due_date)} · {b.category}
                    </span>
                  </span>
                </span>
                <span className="text-right">
                  <span className="block text-[15px] font-semibold tabular-nums">
                    {b.amount_is_estimate ? "± " : ""}
                    {formatEuro(toCents(b.amount))}
                  </span>
                  <DueBadge kind={st.kind} label={st.label} className="mt-0.5" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
