"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { isUuid, READ_ONLY_ERROR, writeContext } from "@/lib/actions";
import { isValidPeriod, periodOf } from "@/lib/dates";
import { generateRecurring } from "@/lib/data/recurring";
import { isChecked, parseIncomeInput, parseOptionalAmount, type FieldErrors } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

export type IncomeFormState = { ok?: boolean; errors?: FieldErrors; error?: string; values?: Record<string, string> };

export async function saveIncome(_prev: IncomeFormState, formData: FormData): Promise<IncomeFormState> {
  const values = Object.fromEntries([...formData.entries()].map(([k, v]) => [k, String(v)]));
  const ctx = await writeContext();
  if (!ctx) return { error: READ_ONLY_ERROR, values };

  const parsed = parseIncomeInput(values);
  if (!parsed.ok) return { errors: parsed.errors, values };

  const row = { ...parsed.data, amount: Number(parsed.data.amount) };
  const supabase = await createClient();
  if (values.id) {
    if (!isUuid(values.id)) return { error: "Onbekend inkomen.", values };
    const { data, error } = await supabase
      .from("income")
      .update(row)
      .eq("id", values.id)
      .eq("household_id", ctx.household.id)
      .select("id");
    if (error || !data?.length) return { error: "Opslaan mislukt. Probeer opnieuw.", values };
    revalidatePath("/", "layout");
    redirect(`/inkomsten?m=${periodOf(parsed.data.received_on)}&bewaard=1`);
  }

  let recurring_id: string | null = null;
  if (isChecked(values, "recurring")) {
    const { data: tpl, error: tplErr } = await supabase
      .from("recurring_income")
      .insert({
        household_id: ctx.household.id,
        description: row.description,
        amount: row.amount,
        frequency: "monthly",
        day_of_month: Number(row.received_on.slice(8, 10)),
        start_period: periodOf(row.received_on),
      })
      .select("id")
      .single();
    if (tplErr || !tpl) return { error: "Opslaan mislukt. Probeer opnieuw.", values };
    recurring_id = tpl.id;
  }
  const { error } = await supabase.from("income").insert({ ...row, recurring_id, household_id: ctx.household.id });
  if (error) return { error: "Opslaan mislukt. Probeer opnieuw.", values };
  if (recurring_id) await generateRecurring(supabase, ctx.household.id);
  revalidatePath("/", "layout");
  // Formulier leegmaken, datum behouden
  return { ok: true, values: { received_on: values.received_on ?? "" } };
}

export async function deleteIncome(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "");
  const ctx = await writeContext();
  if (!ctx || !isUuid(id)) redirect("/inkomsten");
  const supabase = await createClient();
  const { data } = await supabase.from("income").select("received_on").eq("id", id).eq("household_id", ctx.household.id).maybeSingle();
  await supabase.from("income").delete().eq("id", id).eq("household_id", ctx.household.id);
  revalidatePath("/", "layout");
  redirect(data ? `/inkomsten?m=${periodOf(data.received_on)}` : "/inkomsten");
}

export type StartBalanceState = { ok?: boolean; error?: string };

export async function saveStartBalance(_prev: StartBalanceState, formData: FormData): Promise<StartBalanceState> {
  const ctx = await writeContext();
  if (!ctx) return { error: READ_ONLY_ERROR };
  const period = String(formData.get("period") ?? "");
  if (!isValidPeriod(period)) return { error: "Onbekende maand." };
  const parsed = parseOptionalAmount(String(formData.get("start_balance") ?? ""));
  if (!parsed.ok) return { error: "Vul een geldig bedrag in, of laat leeg." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("month_settings")
    .upsert({ household_id: ctx.household.id, period, start_balance: parsed.value === null ? null : Number(parsed.value) }, { onConflict: "household_id,period" });
  if (error) return { error: "Opslaan mislukt. Probeer opnieuw." };
  revalidatePath("/", "layout");
  return { ok: true };
}
