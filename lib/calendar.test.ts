import { describe, expect, it } from "vitest";

import { billDot, dayLabel, monthGrid } from "./calendar";

describe("monthGrid", () => {
  it("december 2026 begint op dinsdag en telt 5 weken", () => {
    const g = monthGrid("2026-12");
    expect(g).toHaveLength(5);
    expect(g[0][0]).toEqual({ date: "2026-11-30", inMonth: false });
    expect(g[0][1]).toEqual({ date: "2026-12-01", inMonth: true });
    expect(g.at(-1)!.at(-1)).toEqual({ date: "2027-01-03", inMonth: false });
  });
  it("februari 2027 (begint op maandag) en een maand van 6 weken", () => {
    expect(monthGrid("2027-02")[0][0].date).toBe("2027-02-01");
    expect(monthGrid("2026-08")).toHaveLength(6);
  });
});

describe("dayLabel en billDot", () => {
  it("Nederlandse dagnaam", () => {
    expect(dayLabel("2026-12-13")).toBe("zondag 13 december");
  });
  it("kleur per status", () => {
    expect(billDot({ status: "paid", due_date: "2026-12-01" }, "2026-12-07")).toBe("paid");
    expect(billDot({ status: "open", due_date: "2026-12-01" }, "2026-12-07")).toBe("overdue");
    expect(billDot({ status: "open", due_date: "2026-12-07" }, "2026-12-07")).toBe("open");
  });
});
