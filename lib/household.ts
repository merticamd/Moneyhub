import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type { HouseholdRole } from "@/lib/types";

export const ACTIVE_HOUSEHOLD_COOKIE = "mh_household";

export type HouseholdMembership = {
  id: string;
  name: string;
  role: HouseholdRole;
};

export type SessionContext = {
  user: { id: string; email: string | null };
  displayName: string | null;
  household: HouseholdMembership;
  households: HouseholdMembership[];
};

/**
 * Ingelogde gebruiker + actief huishouden (uit cookie, anders het eerste).
 * Eén keer per request uitgevoerd dankzij `cache`.
 */
export const getSessionContext = cache(async (): Promise<SessionContext | null> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const claims = auth?.claims;
  if (!claims?.sub) return null;

  const [{ data: memberships, error }, { data: profile }] = await Promise.all([
    supabase
      .from("household_members")
      .select("role, joined_at, household:households(id, name)")
      .eq("user_id", claims.sub)
      .order("joined_at", { ascending: true }),
    supabase.from("profiles").select("display_name").eq("id", claims.sub).maybeSingle(),
  ]);
  if (error) throw error;

  const households: HouseholdMembership[] = (memberships ?? [])
    .filter((m) => m.household)
    .map((m) => ({ id: m.household!.id, name: m.household!.name, role: m.role as HouseholdRole }));

  if (households.length === 0) {
    // Hoort niet te gebeuren: de registratie-trigger maakt altijd een huishouden aan.
    throw new Error("Geen huishouden gevonden voor deze gebruiker.");
  }

  const cookieStore = await cookies();
  const preferred = cookieStore.get(ACTIVE_HOUSEHOLD_COOKIE)?.value;
  const household = households.find((h) => h.id === preferred) ?? households[0];

  return {
    user: { id: claims.sub, email: typeof claims.email === "string" ? claims.email : null },
    displayName: profile?.display_name ?? null,
    household,
    households,
  };
});

/** Zoals getSessionContext, maar stuurt naar /login als er niemand ingelogd is. */
export async function requireSessionContext(): Promise<SessionContext> {
  const ctx = await getSessionContext();
  if (!ctx) redirect("/login");
  return ctx;
}

export function canWrite(role: HouseholdRole) {
  return role === "owner" || role === "member";
}
