import { describe, expect, it } from "vitest";

import { buildIcs, escapeText, foldLine } from "./ical";

describe("ical", () => {
  it("escapet speciale tekens", () => {
    expect(escapeText("a,b;c\\d\ne")).toBe("a\\,b\;c\\\\d\\ne");
  });

  it("vouwt lange regels op 75 bytes", () => {
    const folded = foldLine("SUMMARY:" + "é".repeat(60));
    for (const part of folded.split("\r\n")) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(folded.split("\r\n").slice(1).every((p) => p.startsWith(" "))).toBe(true);
  });

  it("bouwt een hele-dag-afspraak met alarm de dag ervoor", () => {
    const ics = buildIcs(
      [{ id: "b1", name: "Huur", amount: "862.67", due_date: "2026-12-13", structured_ref: null, is_recurring: true }],
      { calendarName: "Moneyhub", stamp: "20261207T100000Z", appUrl: "https://moneyhub.example" },
    );
    expect(ics).toContain("DTSTART;VALUE=DATE:20261213\r\n");
    expect(ics).toContain("DTEND;VALUE=DATE:20261214\r\n");
    expect(ics).toContain("SUMMARY:Huur – € 862\\,67\r\n");
    expect(ics).toContain("TRIGGER:-PT15H");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
});
