import { addDays } from "./dates";
import { SOON_DAYS } from "./due";
import { toCents } from "./money";

export type BillLike = {
  amount: number | string;
  status: string;
  due_date: string;
  category?: string;
};

export type IncomeLike = { amount: number | string };

export type MonthSummary = {
  incomeCents: number;
  billsCents: number;
  paidCents: number;
  openCents: number;
  /** inkomsten − alle facturen van de maand */
  remainingCents: number;
  /** startsaldo + inkomsten − facturen; null zonder startsaldo */
  expectedEndCents: number | null;
  /** 0..1 */
  paidRatio: number;
  billCount: number;
  paidCount: number;
};

export function monthSummary(
  bills: BillLike[],
  income: IncomeLike[],
  startBalance: number | string | null | undefined,
): MonthSummary {
  let billsCents = 0;
  let paidCents = 0;
  let paidCount = 0;
  for (const b of bills) {
    const c = toCents(b.amount);
    billsCents += c;
    if (b.status === "paid") {
      paidCents += c;
      paidCount++;
    }
  }
  const incomeCents = income.reduce((t, i) => t + toCents(i.amount), 0);
  const remainingCents = incomeCents - billsCents;
  const hasStart = startBalance !== null && startBalance !== undefined && startBalance !== "";
  return {
    incomeCents,
    billsCents,
    paidCents,
    openCents: billsCents - paidCents,
    remainingCents,
    expectedEndCents: hasStart ? toCents(startBalance) + remainingCents : null,
    paidRatio: billsCents === 0 ? 0 : paidCents / billsCents,
    billCount: bills.length,
    paidCount,
  };
}

export type WarningGroup<T> = { count: number; cents: number; bills: T[] };

/** Te late facturen en facturen die binnen 7 dagen vervallen (over alle maanden). */
export function dueWarnings<T extends BillLike>(
  bills: T[],
  today: string,
): { overdue: WarningGroup<T>; soon: WarningGroup<T> } {
  const limit = addDays(today, SOON_DAYS);
  const overdue: T[] = [];
  const soon: T[] = [];
  for (const b of bills) {
    if (b.status !== "open") continue;
    if (b.due_date < today) overdue.push(b);
    else if (b.due_date <= limit) soon.push(b);
  }
  const sum = (xs: T[]) => xs.reduce((t, b) => t + toCents(b.amount), 0);
  const byDate = (a: T, b: T) => a.due_date.localeCompare(b.due_date);
  return {
    overdue: { count: overdue.length, cents: sum(overdue), bills: overdue.sort(byDate) },
    soon: { count: soon.length, cents: sum(soon), bills: soon.sort(byDate) },
  };
}

/** Totaal per categorie, grootste eerst. */
export function totalsByCategory(bills: BillLike[]): { category: string; cents: number }[] {
  const map = new Map<string, number>();
  for (const b of bills) {
    const key = b.category ?? "Overig";
    map.set(key, (map.get(key) ?? 0) + toCents(b.amount));
  }
  return [...map.entries()]
    .map(([category, cents]) => ({ category, cents }))
    .sort((a, b) => b.cents - a.cents || a.category.localeCompare(b.category));
}
