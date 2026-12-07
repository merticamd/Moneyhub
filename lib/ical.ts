/** iCalendar (RFC 5545) voor het agenda-abonnement. Puur en getest. */
import { addDays } from "./dates";
import { formatEuro, toCents } from "./money";

export type IcalBill = {
  id: string;
  name: string;
  amount: number | string;
  due_date: string;
  structured_ref: string | null;
  is_recurring: boolean;
};

/** Tekst escapen: \ ; , en nieuwe regels. */
export function escapeText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Regels langer dan 75 bytes vouwen (vervolg begint met een spatie). */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let cur = "";
  let limit = 75;
  for (const ch of line) {
    if (enc.encode(cur + ch).length > limit) {
      parts.push(cur);
      cur = ch;
      limit = 74; // vervolgregels: 1 byte voor de spatie
    } else cur += ch;
  }
  parts.push(cur);
  return parts.join("\r\n ");
}

const compact = (iso: string) => iso.replace(/-/g, "");

export function buildIcs(bills: IcalBill[], opts: { calendarName: string; stamp: string; appUrl: string }): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Moneyhub//Facturen//NL",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(opts.calendarName)}`,
    "X-WR-TIMEZONE:Europe/Brussels",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
  ];
  for (const b of bills) {
    const amount = formatEuro(toCents(b.amount)).replace(/\u00a0/g, " ");
    const desc = [
      `Te betalen: ${amount}`,
      b.structured_ref ? `Mededeling: ${b.structured_ref}` : null,
      b.is_recurring ? "Vaste kost" : null,
      `${opts.appUrl}/facturen/${b.id}`,
    ]
      .filter(Boolean)
      .join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${b.id}@moneyhub`,
      `DTSTAMP:${opts.stamp}`,
      `DTSTART;VALUE=DATE:${compact(b.due_date)}`,
      `DTEND;VALUE=DATE:${compact(addDays(b.due_date, 1))}`,
      `SUMMARY:${escapeText(`${b.name} – ${amount}`)}`,
      `DESCRIPTION:${escapeText(desc)}`,
      `URL:${opts.appUrl}/facturen/${b.id}`,
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeText(`${b.name} vervalt morgen (${amount})`)}`,
      // dag ervoor om 09:00 (start van een hele dag = 00:00)
      "TRIGGER:-PT15H",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
