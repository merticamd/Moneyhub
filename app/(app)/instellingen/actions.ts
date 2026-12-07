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

/** Nieuwe geheime agenda-link; de vorige wordt meteen ongeldig. */
export async function renewCalendarFeed(): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const ctx = await requireSessionContext();
  const supabase = await createClient();
  const { error: revokeError } = await supabase
    .from("calendar_feeds")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_id", ctx.user.id)
    .eq("household_id", ctx.household.id)
    .is("revoked_at", null);
  if (revokeError) return { ok: false, error: "Dat lukte niet. Probeer opnieuw." };
  const { data, error } = await supabase
    .from("calendar_feeds")
    .insert({ user_id: ctx.user.id, household_id: ctx.household.id })
    .select("token")
    .single();
  if (error || !data) return { ok: false, error: "Dat lukte niet. Probeer opnieuw." };
  revalidatePath("/instellingen");
  return { ok: true, token: data.token };
}

export async function revokeCalendarFeed(): Promise<{ ok: boolean; error?: string }> {
  const ctx = await requireSessionContext();
  const supabase = await createClient();
  const { error } = await supabase
    .from("calendar_feeds")
    .update({ revoked_at: new Date().toISOString() })
    .eq("user_id", ctx.user.id)
    .eq("household_id", ctx.household.id)
    .is("revoked_at", null);
  if (error) return { ok: false, error: "Dat lukte niet. Probeer opnieuw." };
  revalidatePath("/instellingen");
  return { ok: true };
}
