import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";

import { addMonths, currentPeriod } from "@/lib/dates";
import { canWrite, requireSessionContext } from "@/lib/household";
import { generationWindow, missingOccurrences, type Template } from "@/lib/recurring";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import type { Frequency } from "@/lib/types";

type Client = SupabaseClient<Database>;

export const BILL_TEMPLATE_COLUMNS =
  "id, name, amount, amount_is_estimate, frequency, day_of_month, category, structured_ref, iban, note, active, start_period, end_period, via_visa";
export const INCOME_TEMPLATE_COLUMNS = "id, description, amount, frequency, day_of_month, active, start_period, end_period";

export type BillTemplateRow = {
  id: string;
  name: string;
  amount: number;
  amount_is_estimate: boolean;
  frequency: Frequency;
  day_of_month: number;
  category: string;
  structured_ref: string | null;
  iban: string | null;
  note: string | null;
  active: boolean;
  start_period: string;
  end_period: string | null;
  via_visa: boolean;
};

export type IncomeTemplateRow = {
  id: string;
  description: string;
  amount: number;
  frequency: Frequency;
  day_of_month: number;
  active: boolean;
  start_period: string;
  end_period: string | null;
};

/** Laatste bestaande periode per sjabloon. */
async function lastPeriods(
  supabase: Client,
  table: "bills" | "income",
  hid: string,
  ids: string[],
  since: string,
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (ids.length === 0) return map;
  const { data, error } = await supabase
    .from(table)
    .select("recurring_id, period")
    .eq("household_id", hid)
    .in("recurring_id", ids)
    .gte("period", since)
    .limit(5000);
  if (error) throw error;
  for (const r of data ?? []) {
    if (!r.recurring_id) continue;
    const cur = map.get(r.recurring_id);
    if (!cur || r.period > cur) map.set(r.recurring_id, r.period);
  }
  return map;
}

/**
 * Zet voor alle actieve sjablonen van een huishouden de facturen en inkomsten
 * klaar voor de huidige maand + 12 maanden. Idempotent: de unieke index
 * (recurring_id, period) voorkomt dubbels, ook bij gelijktijdige aanroepen.
 */
export async function generateRecurring(supabase: Client, hid: string, period = currentPeriod()) {
  const window = generationWindow(period);
  const since = addMonths(period, -24);

  const [bt, it] = await Promise.all([
    supabase.from("recurring_bills").select(BILL_TEMPLATE_COLUMNS).eq("household_id", hid).eq("active", true),
    supabase.from("recurring_income").select(INCOME_TEMPLATE_COLUMNS).eq("household_id", hid).eq("active", true),
  ]);
  if (bt.error) throw bt.error;
  if (it.error) throw it.error;
  const billTemplates = (bt.data ?? []) as BillTemplateRow[];
  const incomeTemplates = (it.data ?? []) as IncomeTemplateRow[];

  const [lastBill, lastIncome] = await Promise.all([
    lastPeriods(supabase, "bills", hid, billTemplates.map((t) => t.id), since),
    lastPeriods(supabase, "income", hid, incomeTemplates.map((t) => t.id), since),
  ]);

  const billRows = billTemplates.flatMap((t) =>
    missingOccurrences(t as Template, window, lastBill.get(t.id) ?? null).map((o) => ({
      household_id: hid,
      recurring_id: t.id,
      name: t.name,
      amount: t.amount,
      amount_is_estimate: t.amount_is_estimate,
      due_date: o.date,
      category: t.category,
      structured_ref: t.structured_ref,
      iban: t.iban,
      note: t.note,
      via_visa: t.via_visa,
    })),
  );
  const incomeRows = incomeTemplates.flatMap((t) =>
    missingOccurrences(t as Template, window, lastIncome.get(t.id) ?? null).map((o) => ({
      household_id: hid,
      recurring_id: t.id,
      description: t.description,
      amount: t.amount,
      received_on: o.date,
    })),
  );

  // per sjabloon invoegen: een dubbel (23505) van een gelijktijdige aanroep
  // laat de rest niet mislukken
  const groups = <T extends { recurring_id: string }>(rows: T[]) => {
    const m = new Map<string, T[]>();
    for (const r of rows) m.set(r.recurring_id, [...(m.get(r.recurring_id) ?? []), r]);
    return [...m.values()];
  };
  const results = await Promise.all([
    ...groups(billRows).map((rows) => supabase.from("bills").insert(rows)),
    ...groups(incomeRows).map((rows) => supabase.from("income").insert(rows)),
  ]);
  for (const r of results) if (r.error && r.error.code !== "23505") throw r.error;
  return { bills: billRows.length, income: incomeRows.length };
}

/** Eén keer per request, voor het actieve huishouden (niet voor alleen-lezen). */
export const ensureRecurring = cache(async () => {
  const ctx = await requireSessionContext();
  if (!canWrite(ctx.household.role)) return;
  const supabase = await createClient();
  await generateRecurring(supabase, ctx.household.id);
});

/** Alle sjablonen voor de pagina Vaste kosten. */
export async function getTemplates() {
  await ensureRecurring();
  const ctx = await requireSessionContext();
  const supabase = await createClient();
  const hid = ctx.household.id;
  const [bt, it] = await Promise.all([
    supabase.from("recurring_bills").select(BILL_TEMPLATE_COLUMNS).eq("household_id", hid).order("active", { ascending: false }).order("name"),
    supabase.from("recurring_income").select(INCOME_TEMPLATE_COLUMNS).eq("household_id", hid).order("active", { ascending: false }).order("description"),
  ]);
  if (bt.error) throw bt.error;
  if (it.error) throw it.error;
  return { ctx, bills: (bt.data ?? []) as BillTemplateRow[], income: (it.data ?? []) as IncomeTemplateRow[] };
}

export async function getBillTemplate(id: string) {
  const ctx = await requireSessionContext();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recurring_bills")
    .select(BILL_TEMPLATE_COLUMNS)
    .eq("household_id", ctx.household.id)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return { ctx, template: data as BillTemplateRow | null };
}

export async function getIncomeTemplate(id: string) {
  const ctx = await requireSessionContext();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recurring_income")
    .select(INCOME_TEMPLATE_COLUMNS)
    .eq("household_id", ctx.household.id)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return { ctx, template: data as IncomeTemplateRow | null };
}
