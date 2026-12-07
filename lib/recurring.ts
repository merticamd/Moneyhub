/** Terugkerende kosten en inkomsten: pure functies (getest). */
import { addMonths, daysInMonth } from "./dates";
import { toCents } from "./money";
import type { Frequency } from "./types";

export const FREQUENCY_MONTHS: Record<Frequency, number> = {
  monthly: 1,
  quarterly: 3,
  semiannual: 6,
  yearly: 12,
};

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  monthly: "Maandelijks",
  quarterly: "Per kwartaal",
  semiannual: "Halfjaarlijks",
  yearly: "Jaarlijks",
};

/** Korte letter voor in een icoontje (M/K/H/J). */
export const FREQUENCY_SHORT: Record<Frequency, string> = {
  monthly: "M",
  quarterly: "K",
  semiannual: "H",
  yearly: "J",
};

/** Hoeveel maanden vooruit we facturen klaarzetten (naast de huidige maand). */
export const MONTHS_AHEAD = 12;

export type Template = {
  frequency: Frequency;
  day_of_month: number;
  start_period: string;
  end_period: string | null;
  active: boolean;
};

function periodIndex(p: string): number {
  const [y, m] = p.split("-").map(Number);
  return y * 12 + (m - 1);
}

/** Vervaldag in een periode; dag 31 in februari → laatste dag van de maand. */
export function dueDateFor(period: string, day: number): string {
  const [y, m] = period.split("-").map(Number);
  const d = Math.min(Math.max(1, day), daysInMonth(y, m));
  return `${period}-${String(d).padStart(2, "0")}`;
}

/** Valt dit sjabloon in deze periode? (start, einde, frequentie) */
export function occursIn(t: Template, period: string): boolean {
  if (!t.active) return false;
  if (period < t.start_period) return false;
  if (t.end_period && period > t.end_period) return false;
  const diff = periodIndex(period) - periodIndex(t.start_period);
  return diff % FREQUENCY_MONTHS[t.frequency] === 0;
}

/** Alle periodes van `from` t.e.m. `to` waarin het sjabloon voorkomt. */
export function occurrencePeriods(t: Template, from: string, to: string): string[] {
  const out: string[] = [];
  for (let p = from; p <= to; p = addMonths(p, 1)) {
    if (occursIn(t, p)) out.push(p);
  }
  return out;
}

/** Venster dat klaargezet wordt: huidige maand + 12 maanden. */
export function generationWindow(current: string): { from: string; to: string } {
  return { from: current, to: addMonths(current, MONTHS_AHEAD) };
}

/**
 * Welke exemplaren (periode + vervaldag) moeten nog aangemaakt worden?
 * Alleen periodes ná het laatste bestaande exemplaar (`lastPeriod`): zo komt
 * een exemplaar dat je zelf verwijderde niet terug.
 */
export function missingOccurrences(
  t: Template,
  window: { from: string; to: string },
  lastPeriod: string | null,
): { period: string; date: string }[] {
  return occurrencePeriods(t, window.from, window.to)
    .filter((p) => lastPeriod === null || p > lastPeriod)
    .map((p) => ({ period: p, date: dueDateFor(p, t.day_of_month) }));
}

/** Bedrag omgerekend naar per maand (kwartaal / 3, jaar / 12), in centen. */
export function monthlyEquivalentCents(amount: number | string, frequency: Frequency): number {
  return Math.round(toCents(amount) / FREQUENCY_MONTHS[frequency]);
}

/** Volgende vervaldag vanaf `today` (null als het sjabloon gedaan is). */
export function nextDueDate(t: Template, today: string): string | null {
  if (!t.active) return null;
  let p = today.slice(0, 7) < t.start_period ? t.start_period : today.slice(0, 7);
  for (let i = 0; i < 25; i++, p = addMonths(p, 1)) {
    if (t.end_period && p > t.end_period) return null;
    if (!occursIn(t, p)) continue;
    const d = dueDateFor(p, t.day_of_month);
    if (d >= today) return d;
  }
  return null;
}
