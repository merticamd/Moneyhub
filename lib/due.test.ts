import { describe, expect, it } from "vitest";

import { dueStatus } from "./due";

const today = "2026-12-07";
const open = (due_date: string) => ({ status: "open", due_date });

describe("dueStatus", () => {
  it.each([
    ["2026-12-04", "overdue", "3 dagen te laat"],
    ["2026-12-06", "overdue", "1 dag te laat"],
    ["2026-12-07", "today", "vandaag"],
    ["2026-12-08", "soon", "morgen"],
    ["2026-12-10", "soon", "nog 3 dagen"],
    ["2026-12-14", "soon", "nog 7 dagen"],
    ["2026-12-15", "later", "nog 8 dagen"],
    ["2027-01-01", "later", "nog 25 dagen"],
  ])("vervaldag %s → %s (%s)", (due, kind, label) => {
    expect(dueStatus(open(due), today)).toMatchObject({ kind, label });
  });

  it("betaald wint altijd", () => {
    expect(dueStatus({ status: "paid", due_date: "2026-11-01" }, today)).toMatchObject({ kind: "paid", label: "Betaald" });
  });
});
