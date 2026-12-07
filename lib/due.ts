import { daysBetween } from "./dates";

export type DueKind = "paid" | "overdue" | "today" | "soon" | "later";

export type DueStatus = {
  kind: DueKind;
  /** dagen tot de vervaldag (negatief = te laat) */
  days: number;
  label: string;
};

export const SOON_DAYS = 7;

/** Badge voor een factuur: "nog 3 dagen", "vandaag", "2 dagen te laat", "Betaald". */
export function dueStatus(bill: { status: string; due_date: string }, today: string): DueStatus {
  const days = daysBetween(today, bill.due_date);
  if (bill.status === "paid") return { kind: "paid", days, label: "Betaald" };
  if (days < 0) {
    const n = -days;
    return { kind: "overdue", days, label: n === 1 ? "1 dag te laat" : `${n} dagen te laat` };
  }
  if (days === 0) return { kind: "today", days, label: "vandaag" };
  if (days === 1) return { kind: "soon", days, label: "morgen" };
  return { kind: days <= SOON_DAYS ? "soon" : "later", days, label: `nog ${days} dagen` };
}
