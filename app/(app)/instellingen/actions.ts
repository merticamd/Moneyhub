"use server";

import { revalidatePath } from "next/cache";

import { requireSessionContext } from "@/lib/household";
import { createClient } from "@/lib/supabase/server";

export type FormState = { ok?: boolean; error?: string };

export async function updateDisplayName(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireSessionContext();
  const displayName = String(formData.get("display_name") ?? "").trim();
  if (displayName.length === 0 || displayName.length > 80) {
    return { error: "Vul een naam in (max. 80 tekens)." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ display_name: displayName }).eq("id", ctx.user.id);
  if (error) return { error: "Opslaan mislukt. Probeer opnieuw." };

  revalidatePath("/", "layout");
  return { ok: true };
}

export async function renameHousehold(_prev: FormState, formData: FormData): Promise<FormState> {
  const ctx = await requireSessionContext();
  if (ctx.household.role !== "owner") return { error: "Alleen de eigenaar kan het huishouden hernoemen." };

  const name = String(formData.get("name") ?? "").trim();
  if (name.length === 0 || name.length > 80) return { error: "Vul een naam in (max. 80 tekens)." };

  const supabase = await createClient();
  const { error } = await supabase.from("households").update({ name }).eq("id", ctx.household.id);
  if (error) return { error: "Opslaan mislukt. Probeer opnieuw." };

  revalidatePath("/", "layout");
  return { ok: true };
}
