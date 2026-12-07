import "server-only";

import { addDays, currentPeriod, periodRange, todayInBrussels } from "@/lib/dates";
import { SOON_DAYS } from "@/lib/due";
import { requireSessionContext } from "@/lib/household";
import { createClient } from "@/lib/supabase/server";
import { ensureRecurring } from "./recurring";

export const BILL_COLUMNS =
  "id, name, amount, amount_is_estimate, due_date, invoice_date, category, structured_ref, iban, note, status, paid_at, recurring_id, period, via_visa";

export type BillRow = {
  id: string;
  name: string;
  amount: number;
  amount_is_estimate: boolean;
  due_date: string;
  invoice_date: string | null;
  category: string;
  structured_ref: string | null;
  iban: string | null;
  note: string | null;
  status: "open" | "paid";
  paid_at: string | null;
  recurring_id: string | null;
  period: string;
  via_visa: boolean;
};

export type IncomeRow = { id: string; description: string; amount: number; received_on: string; recurring_id: string | null };

async function ctxAndClient() {
  const ctx = await requireSessionContext();
  const supabase = await createClient();
  return { ctx, supabase };
}

/** Alles voor het maandoverzicht. */
export async function getMonthData(period: string) {
  await ensureRecurring();
  const { ctx, supabase } = await ctxAndClient();
  const hid = ctx.household.id;
  const today = todayInBrussels();
  const { start, end } = periodRange(period);

  const [bills, income, settings, warnings] = await Promise.all([
    supabase
      .from("bills")
      .select(BILL_COLUMNS)
      .eq("household_id", hid)
      .gte("due_date", start)
      .lte("due_date", end)
      .order("due_date")
      .order("name"),
    supabase
      .from("income")
      .select("id, description, amount, received_on, recurring_id")
      .eq("household_id", hid)
      .gte("received_on", start)
      .lte("received_on", end)
      .order("received_on"),
    supabase.from("month_settings").select("start_balance").eq("household_id", hid).eq("period", period).maybeSingle(),
    supabase
      .from("bills")
      .select("id, name, amount, due_date, status")
      .eq("household_id", hid)
      .eq("status", "open")
      .lte("due_date", addDays(today, SOON_DAYS))
      .order("due_date")
      .limit(200),
  ]);

  for (const r of [bills, income, settings, warnings]) if (r.error) throw r.error;

  return {
    ctx,
    today,
    bills: (bills.data ?? []) as BillRow[],
    income: (income.data ?? []) as IncomeRow[],
    startBalance: settings.data?.start_balance ?? null,
    openDue: (warnings.data ?? []) as Pick<BillRow, "id" | "name" | "amount" | "due_date" | "status">[],
  };
}

export async function getBill(id: string) {
  const { ctx, supabase } = await ctxAndClient();
  const { data, error } = await supabase
    .from("bills")
    .select(BILL_COLUMNS)
    .eq("household_id", ctx.household.id)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return { ctx, bill: data as BillRow | null };
}

export async function getIncome(id: string) {
  const { ctx, supabase } = await ctxAndClient();
  const { data, error } = await supabase
    .from("income")
    .select("id, description, amount, received_on, recurring_id")
    .eq("household_id", ctx.household.id)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return { ctx, income: data as IncomeRow | null };
}

/** Facturen voor het archief: nieuwste eerst, optioneel zoeken en filteren. */
export async function getArchiveBills(opts: { q?: string; status?: "open" | "paid" | "visa" }) {
  const { ctx, supabase } = await ctxAndClient();
  let query = supabase
    .from("bills")
    .select(`${BILL_COLUMNS}, documents(id, mime_type)`)
    .eq("household_id", ctx.household.id)
    .lte("period", currentPeriod()) // toekomstige vaste kosten staan in de kalender
    .order("due_date", { ascending: false })
    .order("name")
    .limit(500);
  if (opts.q) query = query.ilike("name", `%${escapeLike(opts.q)}%`);
  if (opts.status === "visa") query = query.eq("via_visa", true);
  else if (opts.status) query = query.eq("status", opts.status);
  const { data, error } = await query;
  if (error) throw error;
  return {
    ctx,
    today: todayInBrussels(),
    bills: (data ?? []) as (BillRow & { documents: { id: string; mime_type: string | null }[] })[],
  };
}

export type FolderRow = {
  id: string;
  parent_id: string | null;
  name: string;
  kind: string;
  is_system: boolean;
  sort_order: number;
};

export type DocumentRow = {
  id: string;
  title: string;
  kind: string;
  folder_id: string | null;
  document_date: string | null;
  valid_until: string | null;
  mime_type: string | null;
  created_at: string;
};

/** Alle mappen + de documenten in de gekozen map (of zoekresultaten over alle mappen). */
export async function getArchiveDocuments(opts: { folderId: string | null; q?: string }) {
  const { ctx, supabase } = await ctxAndClient();
  const hid = ctx.household.id;
  const docColumns = "id, title, kind, folder_id, document_date, valid_until, mime_type, created_at";

  let docsQuery = supabase.from("documents").select(docColumns).eq("household_id", hid).neq("kind", "invoice");
  if (opts.q) docsQuery = docsQuery.ilike("title", `%${escapeLike(opts.q)}%`).limit(200);
  else if (opts.folderId) docsQuery = docsQuery.eq("folder_id", opts.folderId);
  else docsQuery = docsQuery.is("folder_id", null);

  const [folders, docs, counts] = await Promise.all([
    supabase
      .from("document_folders")
      .select("id, parent_id, name, kind, is_system, sort_order")
      .eq("household_id", hid)
      .order("sort_order")
      .order("name"),
    docsQuery.order("document_date", { ascending: false, nullsFirst: false }).order("title"),
    supabase.from("documents").select("folder_id").eq("household_id", hid).not("folder_id", "is", null),
  ]);
  for (const r of [folders, docs, counts]) if (r.error) throw r.error;

  const docCountByFolder = new Map<string, number>();
  for (const d of counts.data ?? []) {
    if (d.folder_id) docCountByFolder.set(d.folder_id, (docCountByFolder.get(d.folder_id) ?? 0) + 1);
  }

  return {
    ctx,
    folders: (folders.data ?? []) as FolderRow[],
    documents: (docs.data ?? []) as DocumentRow[],
    docCountByFolder,
  };
}

/** % en _ letterlijk zoeken in een ilike-patroon. */
export function escapeLike(s: string) {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}
