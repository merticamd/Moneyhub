"use server";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export type SetPasswordState = { error?: string };

export async function setPassword(_prev: SetPasswordState, formData: FormData): Promise<SetPasswordState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) return { error: "Je wachtwoord moet minstens 8 tekens hebben." };
  if (password !== confirm) return { error: "De twee wachtwoorden zijn niet gelijk." };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { error: "Je link is verlopen. Vraag een nieuwe herstellink aan." };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (/same.*password|different from the old/i.test(error.message)) return { error: "Kies een ander wachtwoord dan je huidige." };
    if (/weak|at least/i.test(error.message)) return { error: "Kies een sterker wachtwoord." };
    return { error: "Opslaan mislukt. Probeer het opnieuw." };
  }
  redirect("/?wachtwoord=ok");
}
