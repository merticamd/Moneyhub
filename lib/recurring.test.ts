import { describe, expect, it } from "vitest";

import {
  dueDateFor,
  generationWindow,
  missingOccurrences,
  monthlyEquivalentCents,
  nextDueDate,
  occurrencePeriods,
  occursIn,
  type Template,
} from "./recurring";

const base: Template = { frequency: "monthly", day_of_month: 13, start_period: "2026-12", end_period: null, active: true };

describe("dueDateFor", () => {
  it("klemt op de laatste dag van de maand", () => {
    expect(dueDateFor("2027-02", 31)).toBe("2027-02-28");
    expect(dueDateFor("2028-02", 31)).toBe("2028-02-29");
    expect(dueDateFor("2027-04", 31)).toBe("2027-04-30");
    expect(dueDateFor("2027-01", 5)).toBe("2027-01-05");
  });
});

describe("occursIn / occurrencePeriods", () => {
  it("maandelijks binnen start en einde", () => {
    const t = { ...base, end_period: "2027-02" };
    expect(occurrencePeriods(t, "2026-11", "2027-04")).toEqual(["2026-12", "2027-01", "2027-02"]);
  });
  it("per kwartaal vanaf de startmaand", () => {
    const t: Template = { ...base, frequency: "quarterly", start_period: "2026-11" };
    expect(occurrencePeriods(t, "2026-12", "2027-12")).toEqual(["2027-02", "2027-05", "2027-08", "2027-11"]);
  });
  it("halfjaarlijks en jaarlijks", () => {
    expect(occurrencePeriods({ ...base, frequency: "semiannual" }, "2026-12", "2027-12")).toEqual(["2026-12", "2027-06", "2027-12"]);
    expect(occurrencePeriods({ ...base, frequency: "yearly", start_period: "2026-03" }, "2026-12", "2028-12")).toEqual(["2027-03", "2028-03"]);
  });
  it("niets als het sjabloon gestopt is", () => {
    expect(occursIn({ ...base, active: false }, "2026-12")).toBe(false);
  });
});

describe("missingOccurrences", () => {
  it("huidige maand + 12 maanden, zonder bestaande", () => {
    const w = generationWindow("2026-12");
    expect(w).toEqual({ from: "2026-12", to: "2027-12" });
    const missing = missingOccurrences(base, w, "2026-12");
    expect(missing).toHaveLength(12);
    expect(missing[0]).toEqual({ period: "2027-01", date: "2027-01-13" });
    expect(missing.at(-1)).toEqual({ period: "2027-12", date: "2027-12-13" });
  });
  it("is idempotent", () => {
    const w = generationWindow("2026-12");
    const all = missingOccurrences(base, w, null);
    expect(all).toHaveLength(13);
    expect(missingOccurrences(base, w, all.at(-1)!.period)).toEqual([]);
  });
  it("een verwijderd exemplaar in het midden komt niet terug", () => {
    const w = generationWindow("2026-12");
    // laatste bestaande = 2027-12, ook al ontbreekt 2027-03
    expect(missingOccurrences(base, w, "2027-12")).toEqual([]);
  });
  it("vult aan na een maandwissel", () => {
    expect(missingOccurrences(base, generationWindow("2027-01"), "2027-12")).toEqual([{ period: "2028-01", date: "2028-01-13" }]);
  });
});

describe("monthlyEquivalentCents", () => {
  it("rekent om naar per maand", () => {
    expect(monthlyEquivalentCents("120.00", "quarterly")).toBe(4000);
    expect(monthlyEquivalentCents(324, "yearly")).toBe(2700);
    expect(monthlyEquivalentCents("862.67", "monthly")).toBe(86267);
    expect(monthlyEquivalentCents("100.00", "semiannual")).toBe(1667);
  });
});

describe("nextDueDate", () => {
  it("deze maand als de dag nog moet komen, anders later", () => {
    expect(nextDueDate(base, "2026-12-07")).toBe("2026-12-13");
    expect(nextDueDate(base, "2026-12-14")).toBe("2027-01-13");
    expect(nextDueDate({ ...base, end_period: "2026-12" }, "2026-12-14")).toBeNull();
    expect(nextDueDate({ ...base, start_period: "2027-03" }, "2026-12-07")).toBe("2027-03-13");
  });
});
