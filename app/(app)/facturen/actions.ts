"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { isUuid, READ_ONLY_ERROR, writeContext, type ActionResult } from "@/lib/actions";
import { attachToBill, uploadFromForm } from "@/lib/data/documents";
import { generateRecurring } from "@/lib/data/recurring";
import { periodOf } from "@/lib/dates";
import { isChecked, parseBillInput, parseRecurringInput, type FieldErrors } from "@/lib/forms";
import { dueDateFor } from "@/lib/recurring";
import { createClient } from "@/lib/supabase/server";

export type BillFormState = { errors?: FieldErrors; error?: string; values?: Record<string, string> };

const SAVE_ERROR = "Opslaan mislukt. Probeer opnieuw.";

export async function saveBill(_prev: BillFormState, formData: FormData): Promise<BillFormState> {
  const values = Object.fromEntries([...formData.entries()].map(([k, v]) => [k, String(v)]));
  const ctx = await writeContext();
  if (!ctx) return { error: READ_ONLY_ERROR, values };
  const hid = ctx.household.id;

  const parsed = parseBillInput(values);
  if (!parsed.ok) return { errors: parsed.errors, values };
  // numeric(12,2): het gevalideerde decimaal ("185.10") is exact als getal
  const row = { ...parsed.data, amount: Number(parsed.data.amount) };

  const supabase = await createClient();
  const id = values.id || null;
  // een gescand bestand (enkel bij een nieuwe factuur)
  const upload = id ? null : uploadFromForm(values, hid);
  if (id && !isUuid(id)) return { error: "Onbekende factuur.", values };

  let existingRecurringId: string | null = null;
  if (id) {
    const { data } = await supabase.from("bills").select("recurring_id").eq("id", id).eq("household_id", hid).maybeSingle();
    if (!data) return { error: "Onbekende factuur.", values };
    existingRecurringId = data.recurring_id;
  }

  // 1. Een exemplaar van een vaste kost
  if (id && existingRecurringId) {
    if (values.scope === "following") {
      const day = Number(row.due_date.slice(8, 10));
      const shared = {
        name: row.name,
        amount: row.amount,
        category: row.category,
        structured_ref: row.structured_ref,
        iban: row.iban,
        via_visa: row.via_visa,
      };
      const { data: tpl, error: tplErr } = await supabase
        .from("recurring_bills")
        .update({ ...shared, day_of_month: day })
        .eq("id", existingRecurringId)
        .eq("household_id", hid)
        .select("amount_is_estimate")
        .maybeSingle();
      if (tplErr || !tpl) return { error: SAVE_ERROR, values };

      // volgende open exemplaren mee aanpassen; betaalde blijven ongewijzigd
      const { data: later } = await supabase
        .from("bills")
        .select("id, period")
        .eq("household_id", hid)
        .eq("recurring_id", existingRecurringId)
        .eq("status", "open")
        .gt("period", periodOf(row.due_date));
      const updates = await Promise.all(
        (later ?? []).map((b) =>
          supabase
            .from("bills")
            .update({ ...shared, amount_is_estimate: tpl.amount_is_estimate, due_date: dueDateFor(b.period, day) })
            .eq("id", b.id)
            .eq("household_id", hid),
        ),
      );
      if (updates.some((u) => u.error)) return { error: SAVE_ERROR, values };
    }
    // dit exemplaar: het bedrag is nu bevestigd, dus geen schatting meer
    const { error } = await supabase
      .from("bills")
      .update({ ...row, amount_is_estimate: false })
      .eq("id", id)
      .eq("household_id", hid);
    if (error) return { error: SAVE_ERROR, values };
    return done(row.due_date);
  }

  // 2. Nieuwe vaste kost (nieuw, of een bestaande factuur die terugkerend wordt)
  if (isChecked(values, "recurring")) {
    const rec = parseRecurringInput(values, row.due_date);
    if (!rec.ok) return { errors: rec.errors, values };
    const { data: tpl, error: tplErr } = await supabase
      .from("recurring_bills")
      .insert({
        household_id: hid,
        name: row.name,
        amount: row.amount,
        category: row.category,
        structured_ref: row.structured_ref,
        iban: row.iban,
        note: row.note,
        via_visa: row.via_visa,
        ...rec.data,
      })
      .select("id")
      .single();
    if (tplErr || !tpl) return { error: SAVE_ERROR, values };

    const linked = { ...row, recurring_id: tpl.id, amount_is_estimate: rec.data.amount_is_estimate };
    const { data: saved, error } = id
      ? await supabase.from("bills").update(linked).eq("id", id).eq("household_id", hid).select("id").maybeSingle()
      : await supabase.from("bills").insert({ ...linked, household_id: hid }).select("id").single();
    if (error || !saved) {
      await supabase.from("recurring_bills").delete().eq("id", tpl.id).eq("household_id", hid);
      return { error: SAVE_ERROR, values };
    }
    if (upload) await attachToBill(supabase, hid, saved.id, row.name, upload);
    await generateRecurring(supabase, hid);
    return done(row.due_date);
  }

  // 3. Gewone factuur
  if (id) {
    const { data, error } = await supabase.from("bills").update(row).eq("id", id).eq("household_id", hid).select("id");
    if (error || !data?.length) return { error: SAVE_ERROR, values };
  } else {
    const { data: saved, error } = await supabase.from("bills").insert({ ...row, household_id: hid }).select("id").single();
    if (error || !saved) return { error: SAVE_ERROR, values };
    if (upload) await attachToBill(supabase, hid, saved.id, row.name, upload);
  }
  return done(row.due_date);
}

function done(dueDate: string): never {
  revalidatePath("/", "layout");
  redirect(`/?m=${periodOf(dueDate)}&bewaard=1`);
}

export async function deleteBill(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  const ctx = await writeContext();
  if (!ctx || !isUuid(id)) redirect("/");
  const supabase = await createClient();
  const { data } = await supabase.from("bills").select("due_date").eq("id", id).eq("household_id", ctx.household.id).maybeSingle();
  await supabase.from("bills").delete().eq("id", id).eq("household_id", ctx.household.id);
  revalidatePath("/", "layout");
  redirect(data ? `/?m=${periodOf(data.due_date)}&verwijderd=1` : "/");
}

/** Afvinken als betaald of terugzetten naar open. */
export async function setBillPaid(id: string, paid: boolean): Promise<ActionResult> {
  const ctx = await writeContext();
  if (!ctx) return { ok: false, error: READ_ONLY_ERROR };
  if (!isUuid(id)) return { ok: false, error: "Onbekende factuur." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bills")
    .update(paid ? { status: "paid", paid_at: new Date().toISOString() } : { status: "open", paid_at: null })
    .eq("id", id)
    .eq("household_id", ctx.household.id)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "Bijwerken mislukt. Probeer opnieuw." };

  revalidatePath("/", "layout");
  return { ok: true };
}
