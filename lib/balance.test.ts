import { describe, expect, it } from "vitest";

import { dueWarnings, monthSummary, totalsByCategory } from "./balance";

const bills = [
  { amount: 850, status: "paid", due_date: "2026-12-01", category: "Wonen" },
  { amount: "85.00", status: "paid", due_date: "2026-12-02", category: "Gezondheid" },
  { amount: 64.99, status: "open", due_date: "2026-12-04", category: "Telecom & internet" },
  { amount: 245, status: "paid", due_date: "2026-12-05", category: "Auto & vervoer" },
  { amount: 13.99, status: "open", due_date: "2026-12-08", category: "Abonnementen" },
  { amount: 185, status: "open", due_date: "2026-12-10", category: "Energie & water" },
  { amount: 213.31, status: "open", due_date: "2026-12-12", category: "Verzekeringen" },
  { amount: 245, status: "open", due_date: "2026-12-20", category: "Belastingen" },
];
const income = [{ amount: 2900 }, { amount: "250.00" }];

describe("monthSummary", () => {
  it("berekent het maandoverzicht in centen", () => {
    const s = monthSummary(bills, income, 1200);
    expect(s).toMatchObject({
      incomeCents: 315000,
      billsCents: 190229,
      paidCents: 118000,
      openCents: 72229,
      remainingCents: 124771,
      expectedEndCents: 244771,
      billCount: 8,
      paidCount: 3,
    });
    expect(s.paidRatio).toBeCloseTo(0.6203, 3);
  });

  it("zonder startsaldo geen verwacht eindsaldo", () => {
    expect(monthSummary(bills, income, null).expectedEndCents).toBeNull();
    expect(monthSummary(bills, income, 0).expectedEndCents).toBe(124771);
  });

  it("lege maand", () => {
    expect(monthSummary([], [], null)).toMatchObject({ remainingCents: 0, paidRatio: 0, billCount: 0 });
  });

  it("negatief als facturen hoger zijn dan inkomsten", () => {
    expect(monthSummary(bills, [], null).remainingCents).toBe(-190229);
  });
});

describe("dueWarnings", () => {
  it("splitst te laat en binnen 7 dagen", () => {
    const w = dueWarnings(bills, "2026-12-07");
    expect(w.overdue).toMatchObject({ count: 1, cents: 6499 });
    expect(w.soon).toMatchObject({ count: 3, cents: 41230 });
    expect(w.soon.bills.map((b) => b.due_date)).toEqual(["2026-12-08", "2026-12-10", "2026-12-12"]);
  });

  it("vandaag telt als binnenkort, niet als te laat", () => {
    const w = dueWarnings([{ amount: 1, status: "open", due_date: "2026-12-07" }], "2026-12-07");
    expect(w.overdue.count).toBe(0);
    expect(w.soon.count).toBe(1);
  });
});

describe("totalsByCategory", () => {
  it("sorteert van groot naar klein", () => {
    const t = totalsByCategory(bills);
    expect(t[0]).toEqual({ category: "Wonen", cents: 85000 });
    expect(t.map((x) => x.category).slice(1, 3)).toEqual(["Auto & vervoer", "Belastingen"]);
    expect(t).toHaveLength(8);
  });
});
