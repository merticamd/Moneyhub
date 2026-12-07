import { describe, expect, it } from "vitest";

import { parseBillInput, parseCategoryName, parseFolderName, parseIncomeInput, parseOptionalAmount, parseRecurringInput } from "./forms";

const valid = {
  name: " Elektriciteit & gas ",
  amount: "185,00",
  due_date: "2026-12-10",
  invoice_date: "26/11/2026",
  category: "Energie & water",
  structured_ref: "090933755493",
  iban: "be71096123456769",
  note: "",
};

describe("parseBillInput", () => {
  it("geldige factuur", () => {
    const r = parseBillInput(valid);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data).toEqual({
      name: "Elektriciteit & gas",
      amount: "185.00",
      due_date: "2026-12-10",
      invoice_date: "2026-11-26",
      category: "Energie & water",
      structured_ref: "+++090/9337/55493+++",
      iban: "BE71 0961 2345 6769",
      note: null,
      via_visa: false,
    });
    expect(r.warnings).toEqual({});
  });

  it("verplichte velden", () => {
    const r = parseBillInput({ name: "", amount: "abc", due_date: "31/02/2026", category: "x".repeat(41) });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.errors).sort()).toEqual(["amount", "category", "due_date", "name"]);
  });

  it("foute mededeling en IBAN: waarschuwing, niet blokkeren", () => {
    const r = parseBillInput({ ...valid, structured_ref: "+++090/9337/55494+++", iban: "BE71 0961 2345 6768" });
    expect(r.ok).toBe(true);
    expect(r.warnings).toHaveProperty("structured_ref");
    expect(r.warnings).toHaveProperty("iban");
  });

  it("vrije mededeling zonder waarschuwing", () => {
    const r = parseBillInput({ ...valid, structured_ref: "Klantnr 1234" });
    expect(r.ok && r.data.structured_ref).toBe("Klantnr 1234");
    expect(r.warnings).toEqual({});
  });

  it("categorie standaard Overig", () => {
    const r = parseBillInput({ ...valid, category: "" });
    expect(r.ok && r.data.category).toBe("Overig");
  });
});

describe("parseIncomeInput", () => {
  it("geldig", () => {
    const r = parseIncomeInput({ description: "Loon", amount: "2.900,00", received_on: "25/12/2026" });
    expect(r).toMatchObject({ ok: true, data: { description: "Loon", amount: "2900.00", received_on: "2026-12-25" } });
  });

  it("ongeldig", () => {
    const r = parseIncomeInput({ description: "", amount: "-5", received_on: "" });
    expect(r.ok).toBe(false);
  });
});

describe("kleine helpers", () => {
  it("parseOptionalAmount", () => {
    expect(parseOptionalAmount("")).toEqual({ ok: true, value: null });
    expect(parseOptionalAmount("1.200,00")).toEqual({ ok: true, value: "1200.00" });
    expect(parseOptionalAmount("x")).toEqual({ ok: false });
  });

  it("parseCategoryName", () => {
    expect(parseCategoryName("  Kinderen   school ")).toEqual({ ok: true, name: "Kinderen school" });
    expect(parseCategoryName(" ")).toMatchObject({ ok: false });
    expect(parseCategoryName("x".repeat(41))).toMatchObject({ ok: false });
  });

  it("eigen categorie in een factuur", () => {
    const r = parseBillInput({ ...valid, category: "Hobby" });
    expect(r.ok && r.data.category).toBe("Hobby");
  });

  it("parseFolderName", () => {
    expect(parseFolderName("  Auto   onderhoud ")).toEqual({ ok: true, name: "Auto onderhoud" });
    expect(parseFolderName("")).toMatchObject({ ok: false });
    expect(parseFolderName("a/b")).toMatchObject({ ok: false });
  });
});

describe("Visa en terugkerend", () => {
  it("leest het Visa-vinkje", () => {
    const base = { name: "Fnac", amount: "40", due_date: "2026-12-01" };
    const yes = parseBillInput({ ...base, via_visa: "on" });
    const no = parseBillInput(base);
    expect(yes.ok && yes.data.via_visa).toBe(true);
    expect(no.ok && no.data.via_visa).toBe(false);
  });

  it("standaard dag en start uit de vervaldatum", () => {
    const r = parseRecurringInput({}, "2026-12-13");
    expect(r).toEqual({
      ok: true,
      data: { frequency: "monthly", day_of_month: 13, start_period: "2026-12", end_period: null, amount_is_estimate: false },
    });
  });

  it("frequentie, dag, einddatum en schatting", () => {
    const r = parseRecurringInput(
      { frequency: "quarterly", day_of_month: "31", end_date: "2029-08-05", amount_is_estimate: "on" },
      "2026-12-10",
    );
    expect(r.ok && r.data).toEqual({
      frequency: "quarterly",
      day_of_month: 31,
      start_period: "2026-12",
      end_period: "2029-08",
      amount_is_estimate: true,
    });
  });

  it("weigert foute waarden", () => {
    const r = parseRecurringInput({ frequency: "wekelijks", day_of_month: "40", end_date: "2026-01-01" }, "2026-12-10");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["day_of_month", "end_date", "frequency"]);
  });
});
