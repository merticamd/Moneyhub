import "server-only";

import { cache } from "react";

import { requireSessionContext } from "@/lib/household";
import { createClient } from "@/lib/supabase/server";
import { CATEGORIES } from "@/lib/types";

export type CategoryRow = { id: string; name: string };

/**
 * De categorieën van het huishouden, in volgorde; "Overig" altijd laatst.
 * Valt terug op de standaardlijst als de tabel (nog) niet bestaat.
 */
export const getCategories = cache(async (): Promise<CategoryRow[]> => {
  const ctx = await requireSessionContext();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bill_categories")
    .select("id, name, sort_order")
    .eq("household_id", ctx.household.id)
    .order("sort_order")
    .order("name");
  if (error || !data?.length) return CATEGORIES.map((name) => ({ id: "", name }));
  return sortCategories(data);
});

export async function getCategoryNames(): Promise<string[]> {
  return (await getCategories()).map((c) => c.name);
}

function sortCategories(rows: { id: string; name: string; sort_order: number }[]): CategoryRow[] {
  return [...rows]
    .sort((a, b) => {
      if (a.name === "Overig") return 1;
      if (b.name === "Overig") return -1;
      return a.sort_order - b.sort_order || a.name.localeCompare(b.name, "nl-BE");
    })
    .map(({ id, name }) => ({ id, name }));
}
