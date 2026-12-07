/** Kalenderhulp (puur, getest). Week begint op maandag. */
import { addDays, periodRange } from "./dates";

export type GridDay = { date: string; inMonth: boolean };

/** Volledige weken (ma–zo) die de maand bedekken. */
export function monthGrid(period: string): GridDay[][] {
  const { start, end } = periodRange(period);
  const [y, m, d] = start.split("-").map(Number);
  const weekday = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // 0 = maandag
  let cur = addDays(start, -weekday);
  const weeks: GridDay[][] = [];
  while (cur <= end) {
    const week: GridDay[] = [];
    for (let i = 0; i < 7; i++) {
      week.push({ date: cur, inMonth: cur.startsWith(period) });
      cur = addDays(cur, 1);
    }
    weeks.push(week);
  }
  return weeks;
}

/** "2026-12-13" → "zondag 13 december". */
export function dayLabel(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("nl-BE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

export type DotKind = "overdue" | "open" | "paid" | "income";

/** Kleurbolletje voor een factuur op een dag. */
export function billDot(bill: { status: string; due_date: string }, today: string): DotKind {
  if (bill.status === "paid") return "paid";
  return bill.due_date < today ? "overdue" : "open";
}
