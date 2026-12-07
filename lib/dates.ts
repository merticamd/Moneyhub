/**
 * Datums als ISO-strings "YYYY-MM-DD" (kolomtype `date`) en perioden "YYYY-MM".
 * "Vandaag" altijd in Europe/Brussels, nooit via toISOString().
 */
export const TIME_ZONE = "Europe/Brussels";

const MONTHS = [
  "januari",
  "februari",
  "maart",
  "april",
  "mei",
  "juni",
  "juli",
  "augustus",
  "september",
  "oktober",
  "november",
  "december",
];

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const PERIOD_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** Vandaag in Brussel als "YYYY-MM-DD". */
export function todayInBrussels(now: Date = new Date()): string {
  // en-CA geeft het formaat YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function isValidIsoDate(iso: string): boolean {
  const m = ISO_RE.exec(iso);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return mo >= 1 && mo <= 12 && d >= 1 && d <= daysInMonth(y, mo);
}

export function isValidPeriod(period: string): boolean {
  return PERIOD_RE.test(period);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** "2026-12-07" → "07/12/2026". */
export function formatDate(iso: string): string {
  const m = ISO_RE.exec(iso);
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** "7/12/2026", "07-12-2026", "07.12.2026" of ISO → "2026-12-07"; null als ongeldig. */
export function parseDate(input: string): string | null {
  const s = input.trim();
  if (ISO_RE.test(s)) return isValidIsoDate(s) ? s : null;
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return isValidIsoDate(iso) ? iso : null;
}

/** "2026-12-07" → "2026-12". */
export function periodOf(iso: string): string {
  return iso.slice(0, 7);
}

export function currentPeriod(now: Date = new Date()): string {
  return periodOf(todayInBrussels(now));
}

/** Periode verschuiven: addMonths("2026-12", 1) → "2027-01". */
export function addMonths(period: string, n: number): string {
  const [y, m] = period.split("-").map(Number);
  const idx = y * 12 + (m - 1) + n;
  const ny = Math.floor(idx / 12);
  const nm = (idx % 12) + 1;
  return `${ny}-${String(nm).padStart(2, "0")}`;
}

/** "2026-12" → "December 2026". */
export function periodLabel(period: string): string {
  const [y, m] = period.split("-").map(Number);
  const name = MONTHS[m - 1] ?? "";
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${y}`;
}

/** "2026-12" → "december". */
export function monthName(period: string): string {
  return MONTHS[Number(period.split("-")[1]) - 1] ?? "";
}

/** Eerste en laatste dag van een periode. */
export function periodRange(period: string): { start: string; end: string } {
  const [y, m] = period.split("-").map(Number);
  return { start: `${period}-01`, end: `${period}-${String(daysInMonth(y, m)).padStart(2, "0")}` };
}

function isoToUtcDays(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

/** Aantal dagen van `from` tot `to` (negatief als `to` vroeger is). */
export function daysBetween(from: string, to: string): number {
  return Math.round(isoToUtcDays(to) - isoToUtcDays(from));
}

export function addDays(iso: string, n: number): string {
  const date = new Date((isoToUtcDays(iso) + n) * 86_400_000);
  return date.toISOString().slice(0, 10); // UTC-rekenen op een pure datum: veilig
}
