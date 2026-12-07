"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { isUuid, READ_ONLY_ERROR, writeContext, type ActionResult } from "@/lib/actions";
import { generateRecurring } from "@/lib/data/recurring";
import { todayInBrussels } from "@/lib/dates";
import { parseBillInput, parseIncomeInput, parseRecurringInput, type FieldErrors } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

export type TemplateFormState = { errors?: FieldErrors; error?: string; values?: Record<string, string> };
type Kind = "bill" | "income";

const TABLES = {
  bill: { template: "recurring_bills", rows: "bills", date: "due_date" },
  income: { template: "recurring_income", rows: "income", date: "received_on" },
} as const;

/** Toekomstige open exemplaren weghalen (betaalde blijven altijd staan). */
async function removeFutureOpen(supabase: Awaited<ReturnType<typeof createClient>>, kind: Kind, hid: string, id: string) {
  const today = todayInBrussels();
  if (kind === "bill") {
    return supabase.from("bills").delete().eq("household_id", hid).eq("recurring_id", id).eq("status", "open").gte("due_date", today);
  }
  return supabase.from("income").delete().eq("household_id", hid).eq("recurring_id", id).gte("received_on", today);
}

function refresh() {
  revalidatePath("/", "layout");
}

/** Sjabloon aanpassen: geldt voor deze en alle volgende maanden. */
export async function saveTemplate(_prev: TemplateFormState, formData: FormData): Promise<TemplateFormState> {
  const values = Object.fromEntries([...formData.entries()].map(([k, v]) => [k, String(v)]));
  const ctx = await writeContext();
  if (!ctx) return { error: READ_ONLY_ERROR, values };
  const kind: Kind = values.kind === "income" ? "income" : "bill";
  const id = values.id;
  if (!isUuid(id)) return { error: "Onbekende vaste kost.", values };
  const hid = ctx.household.id;
  const supabase = await createClient();

  const { data: current } = await supabase
    .from(TABLES[kind].template)
    .select("start_period")
    .eq("id", id)
    .eq("household_id", hid)
    .maybeSingle();
  if (!current) return { error: "Onbekende vaste kost.", values };
  const startDate = `${current.start_period}-01`;

  const rec = parseRecurringInput(values, startDate);
  let error: { message: string } | null = null;
  if (kind === "bill") {
    const bill = parseBillInput({ ...values, due_date: startDate });
    if (!bill.ok || !rec.ok) return { errors: { ...(bill.ok ? {} : bill.errors), ...(rec.ok ? {} : rec.errors) }, values };
    const b = bill.data;
    ({ error } = await supabase
      .from("recurring_bills")
      .update({
        name: b.name,
        amount: Number(b.amount),
        category: b.category,
        structured_ref: b.structured_ref,
        iban: b.iban,
        note: b.note,
        via_visa: b.via_visa,
        frequency: rec.data.frequency,
        day_of_month: rec.data.day_of_month,
        end_period: rec.data.end_period,
        amount_is_estimate: rec.data.amount_is_estimate,
      })
      .eq("id", id)
      .eq("household_id", hid));
  } else {
    const inc = parseIncomeInput({ ...values, received_on: startDate });
    if (!inc.ok || !rec.ok) return { errors: { ...(inc.ok ? {} : inc.errors), ...(rec.ok ? {} : rec.errors) }, values };
    ({ error } = await supabase
      .from("recurring_income")
      .update({
        description: inc.data.description,
        amount: Number(inc.data.amount),
        frequency: rec.data.frequency,
        day_of_month: rec.data.day_of_month,
        end_period: rec.data.end_period,
      })
      .eq("id", id)
      .eq("household_id", hid));
  }
  if (error) return { error: "Opslaan mislukt. Probeer opnieuw.", values };

  // toekomstige open exemplaren opnieuw opbouwen met de nieuwe gegevens
  const del = await removeFutureOpen(supabase, kind, hid, id);
  if (del.error) return { error: "Opslaan mislukt. Probeer opnieuw.", values };
  await generateRecurring(supabase, hid);
  refresh();
  redirect("/vaste-kosten?bewaard=1");
}

async function setActive(kind: Kind, id: string, active: boolean): Promise<ActionResult> {
  const ctx = await writeContext();
  if (!ctx) return { ok: false, error: READ_ONLY_ERROR };
  if (!isUuid(id)) return { ok: false, error: "Onbekende vaste kost." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from(TABLES[kind].template)
    .update({ active })
    .eq("id", id)
    .eq("household_id", ctx.household.id)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "Dat lukte niet. Probeer opnieuw." };
  if (active) await generateRecurring(supabase, ctx.household.id);
  else await removeFutureOpen(supabase, kind, ctx.household.id, id);
  refresh();
  return { ok: true };
}

export async function stopTemplate(kind: Kind, id: string) {
  return setActive(kind, id, false);
}

export async function resumeTemplate(kind: Kind, id: string) {
  return setActive(kind, id, true);
}

/** Sjabloon weg; toekomstige open exemplaren ook. Betaalde en voorbije blijven. */
export async function deleteTemplate(kind: Kind, id: string): Promise<ActionResult> {
  const ctx = await writeContext();
  if (!ctx) return { ok: false, error: READ_ONLY_ERROR };
  if (!isUuid(id)) return { ok: false, error: "Onbekende vaste kost." };
  const supabase = await createClient();
  const del = await removeFutureOpen(supabase, kind, ctx.household.id, id);
  if (del.error) return { ok: false, error: "Dat lukte niet. Probeer opnieuw." };
  const { error } = await supabase.from(TABLES[kind].template).delete().eq("id", id).eq("household_id", ctx.household.id);
  if (error) return { ok: false, error: "Dat lukte niet. Probeer opnieuw." };
  refresh();
  return { ok: true };
}
