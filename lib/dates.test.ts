import { describe, expect, it } from "vitest";

import {
  addDays,
  addMonths,
  currentPeriod,
  daysBetween,
  daysInMonth,
  formatDate,
  isValidIsoDate,
  isValidPeriod,
  parseDate,
  periodLabel,
  periodOf,
  periodRange,
  todayInBrussels,
} from "./dates";

describe("todayInBrussels", () => {
  it("gebruikt de Brusselse datum, niet UTC", () => {
    // 31/12 23:30 UTC = 1/1 00:30 in Brussel (winter, UTC+1)
    expect(todayInBrussels(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
    // 30/06 22:30 UTC = 1/7 00:30 in Brussel (zomer, UTC+2)
    expect(todayInBrussels(new Date("2026-06-30T22:30:00Z"))).toBe("2026-07-01");
    expect(todayInBrussels(new Date("2026-06-30T21:30:00Z"))).toBe("2026-06-30");
  });

  it("currentPeriod volgt Brussel", () => {
    expect(currentPeriod(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01");
  });
});

describe("formatDate / parseDate", () => {
  it("formatteert als dd/mm/jjjj", () => {
    expect(formatDate("2026-12-07")).toBe("07/12/2026");
  });

  it.each([
    ["07/12/2026", "2026-12-07"],
    ["7/12/2026", "2026-12-07"],
    ["7-1-2027", "2027-01-07"],
    ["29.02.2028", "2028-02-29"],
    ["2026-12-07", "2026-12-07"],
  ])("%s → %s", (input, expected) => {
    expect(parseDate(input)).toBe(expected);
  });

  it.each(["31/02/2026", "29/02/2026", "2026-13-01", "12/2026", "", "morgen"])("%s is ongeldig", (input) => {
    expect(parseDate(input)).toBeNull();
  });
});

describe("perioden", () => {
  it("addMonths over jaargrenzen", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-05", 12)).toBe("2027-05");
    expect(addMonths("2026-05", -17)).toBe("2024-12");
  });

  it("labels en bereik", () => {
    expect(periodLabel("2026-12")).toBe("December 2026");
    expect(periodOf("2026-02-14")).toBe("2026-02");
    expect(periodRange("2028-02")).toEqual({ start: "2028-02-01", end: "2028-02-29" });
    expect(periodRange("2026-04")).toEqual({ start: "2026-04-01", end: "2026-04-30" });
  });

  it("validatie", () => {
    expect(isValidPeriod("2026-12")).toBe(true);
    expect(isValidPeriod("2026-13")).toBe(false);
    expect(isValidIsoDate("2026-02-29")).toBe(false);
    expect(daysInMonth(2026, 2)).toBe(28);
  });
});

describe("dagen rekenen", () => {
  it("daysBetween ongevoelig voor zomeruur", () => {
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
    expect(daysBetween("2026-12-07", "2026-12-04")).toBe(-3);
    expect(daysBetween("2026-12-31", "2027-01-01")).toBe(1);
  });

  it("addDays", () => {
    expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});
