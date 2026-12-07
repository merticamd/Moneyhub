import { describe, expect, it } from "vitest";

import { centsToDecimal, centsToInput, formatEuro, parseAmount, sumCents, toCents } from "./money";

describe("formatEuro", () => {
  it("formatteert in nl-BE", () => {
    expect(formatEuro(123456).replace(/\s/g, " ")).toBe("€ 1.234,56");
    expect(formatEuro(5).replace(/\s/g, " ")).toBe("€ 0,05");
    expect(formatEuro(-1999).replace(/\s/g, " ")).toBe("€ -19,99");
  });
});

describe("toCents", () => {
  it.each([
    [12.34, 1234],
    ["12.34", 1234],
    [0.1 + 0.2, 30],
    [1999.995, 200000],
    [null, 0],
    ["", 0],
    ["abc", 0],
  ])("%s → %i", (input, expected) => {
    expect(toCents(input as number | string | null)).toBe(expected);
  });
});

describe("centsToDecimal", () => {
  it.each([
    [123456, "1234.56"],
    [5, "0.05"],
    [100, "1.00"],
    [-1999, "-19.99"],
    [0, "0.00"],
  ])("%i → %s", (cents, expected) => {
    expect(centsToDecimal(cents)).toBe(expected);
  });

  it("centsToInput gebruikt een komma", () => {
    expect(centsToInput(18500)).toBe("185,00");
  });
});

describe("parseAmount", () => {
  it.each([
    ["1.234,56", 123456],
    ["1234,56", 123456],
    ["1234,5", 123450],
    ["€ 12", 1200],
    ["12 EUR", 1200],
    ["12.50", 1250],
    ["12.5", 1250],
    ["1.234", 123400],
    ["1.234.567", 123456700],
    ["1,234.56", 123456],
    ["1 234,00", 123400],
    ["0,99", 99],
    [",5", 50],
    ["-20,00", -2000],
  ])("%s → %i centen", (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });

  it.each(["", "abc", "12,345,6", "1,2,3", "12,999", "12..5", "1.23.4"])("%s is ongeldig", (input) => {
    expect(parseAmount(input)).toBeNull();
  });
});

describe("sumCents", () => {
  it("telt exact op", () => {
    expect(sumCents([10, 20, 1])).toBe(31);
    expect(sumCents([])).toBe(0);
  });
});
