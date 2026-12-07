import { describe, expect, it } from "vitest";

import { formatIban, formatStructuredRef, isValidIban, isValidStructuredRef, normalizeIban } from "./belgian";

describe("gestructureerde mededeling", () => {
  it.each(["+++090/9337/55493+++", "090/9337/55493", "090933755493", "***090/9337/55493***"])("%s is geldig", (ref) => {
    expect(isValidStructuredRef(ref)).toBe(true);
  });

  it("rest 0 wordt 97", () => {
    // 0000000097 mod 97 = 0 → controlegetal 97
    expect(isValidStructuredRef("000000009797")).toBe(true);
    expect(isValidStructuredRef("000000009700")).toBe(false);
  });

  it.each(["+++090/9337/55494+++", "12345", "", "abc/defg/hijkl"])("%s is ongeldig", (ref) => {
    expect(isValidStructuredRef(ref)).toBe(false);
  });

  it("formatteert", () => {
    expect(formatStructuredRef("090933755493")).toBe("+++090/9337/55493+++");
    expect(formatStructuredRef(" vrije tekst ")).toBe("vrije tekst");
  });
});

describe("IBAN", () => {
  it.each(["BE71 0961 2345 6769", "be71096123456769", "BE68539007547034", "NL91ABNA0417164300", "DE89 3704 0044 0532 0130 00"])(
    "%s is geldig",
    (iban) => {
      expect(isValidIban(iban)).toBe(true);
    },
  );

  it.each(["BE71 0961 2345 6768", "BE7109612345676", "NL91ABNA041716430", "XX00", ""])("%s is ongeldig", (iban) => {
    expect(isValidIban(iban)).toBe(false);
  });

  it("normaliseert en formatteert", () => {
    expect(normalizeIban("be71 0961-2345 6769")).toBe("BE71096123456769");
    expect(formatIban("be71096123456769")).toBe("BE71 0961 2345 6769");
  });
});
