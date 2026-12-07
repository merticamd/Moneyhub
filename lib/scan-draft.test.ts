import { describe, expect, it } from "vitest";

import { isOwnStoragePath, toBillDraft, type ScanResult } from "./scan-draft";

const base: ScanResult = {
  name: "  Engie   Electrabel ",
  amount: 185.4,
  due_date: "2026-12-20",
  invoice_date: "2026-12-01",
  structured_ref: "090933755493",
  iban: "be68539007547034",
  category: "energie & water",
  note: null,
};
const cats = ["Wonen", "Energie & water", "Overig"];

describe("toBillDraft", () => {
  it("zet geldige velden om naar formulierwaarden", () => {
    expect(toBillDraft(base, cats, "2026-12-07")).toEqual({
      name: "Engie Electrabel",
      amount: "185,40",
      due_date: "2026-12-20",
      invoice_date: "2026-12-01",
      category: "Energie & water",
      structured_ref: "+++090/9337/55493+++",
      iban: "BE68 5390 0754 7034",
      note: "",
    });
  });

  it("laat ongeldige waarden leeg en valt terug op Overig", () => {
    const d = toBillDraft(
      { ...base, amount: -5, due_date: "2026-02-31", invoice_date: null, category: "Snoep" },
      cats,
      "2026-12-07",
    );
    expect(d.amount).toBe("");
    expect(d.due_date).toBe("2026-12-07");
    expect(d.category).toBe("Overig");
  });

  it("gebruikt de factuurdatum als er geen vervaldatum is", () => {
    expect(toBillDraft({ ...base, due_date: null }, cats, "2026-12-07").due_date).toBe("2026-12-01");
  });
});

describe("isOwnStoragePath", () => {
  const hid = "11111111-1111-4111-8111-111111111111";
  it("enkel bestanden in de eigen map", () => {
    expect(isOwnStoragePath(`${hid}/22222222-2222-4222-8222-222222222222.pdf`, hid)).toBe(true);
    expect(isOwnStoragePath(`99999999-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.pdf`, hid)).toBe(false);
    expect(isOwnStoragePath(`${hid}/../x.pdf`, hid)).toBe(false);
    expect(isOwnStoragePath(`${hid}/22222222-2222-4222-8222-222222222222.exe`, hid)).toBe(false);
  });
});
