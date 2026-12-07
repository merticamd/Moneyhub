"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { isUuid, READ_ONLY_ERROR, writeContext, type ActionResult } from "@/lib/actions";
import { periodOf } from "@/lib/dates";
import { parseBillInput, type FieldErrors } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

export type BillFormState = { errors?: FieldErrors; error?: string; values?: Record<string, string> };

export async function saveBill(_prev: BillFormState, formData: FormData): Promise<BillFormState> {
  const values = Object.fromEntries([...formData.entries()].map(([k, v]) => [k, String(v)]));
  const ctx = await writeContext();
  if (!ctx) return { error: READ_ONLY_ERROR, values };

  const parsed = parseBillInput(values);
  if (!parsed.ok) return { errors: parsed.errors, values };

  // numeric(12,2): het gevalideerde decimaal ("185.10") is exact als getal
  const row = { ...parsed.data, amount: Number(parsed.data.amount) };
  const supabase = await createClient();
  const id = values.id;
  if (id) {
    if (!isUuid(id)) return { error: "Onbekende factuur.", values };
    const { data, error } = await supabase
      .from("bills")
      .update(row)
      .eq("id", id)
      .eq("household_id", ctx.household.id)
      .select("id");
    if (error || !data?.length) return { error: "Opslaan mislukt. Probeer opnieuw.", values };
  } else {
    const { error } = await supabase.from("bills").insert({ ...row, household_id: ctx.household.id });
    if (error) return { error: "Opslaan mislukt. Probeer opnieuw.", values };
  }

  revalidatePath("/", "layout");
  redirect(`/?m=${periodOf(parsed.data.due_date)}&bewaard=1`);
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
