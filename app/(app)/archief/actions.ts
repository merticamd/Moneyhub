"use server";

import { revalidatePath } from "next/cache";

import { isUuid, READ_ONLY_ERROR, writeContext, type ActionResult } from "@/lib/actions";
import { parseFolderName } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

function folderError(code: string | undefined): string {
  if (code === "23505") return "Er bestaat hier al een map met die naam.";
  if (code === "23503") return "Deze map bevat nog documenten. Verplaats of verwijder die eerst.";
  if (code === "23514") return "Een map kan niet in zichzelf of in een eigen submap staan.";
  return "Dat lukte niet. Probeer opnieuw.";
}

export async function createFolder(parentId: string | null, rawName: string): Promise<ActionResult> {
  const ctx = await writeContext();
  if (!ctx) return { ok: false, error: READ_ONLY_ERROR };
  if (parentId !== null && !isUuid(parentId)) return { ok: false, error: "Onbekende map." };
  const parsed = parseFolderName(rawName);
  if (!parsed.ok) return { ok: false, error: parsed.error };

  const supabase = await createClient();
  const { error } = await supabase
    .from("document_folders")
    .insert({ household_id: ctx.household.id, parent_id: parentId, name: parsed.name });
  if (error) return { ok: false, error: folderError(error.code) };
  revalidatePath("/archief");
  return { ok: true };
}

export async function renameFolder(id: string, rawName: string): Promise<ActionResult> {
  const ctx = await writeContext();
  if (!ctx) return { ok: false, error: READ_ONLY_ERROR };
  if (!isUuid(id)) return { ok: false, error: "Onbekende map." };
  const parsed = parseFolderName(rawName);
  if (!parsed.ok) return { ok: false, error: parsed.error };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("document_folders")
    .update({ name: parsed.name })
    .eq("id", id)
    .eq("household_id", ctx.household.id)
    .select("id");
  if (error) return { ok: false, error: folderError(error.code) };
  if (!data?.length) return { ok: false, error: "Onbekende map." };
  revalidatePath("/archief");
  return { ok: true };
}

export async function deleteFolder(id: string): Promise<ActionResult> {
  const ctx = await writeContext();
  if (!ctx) return { ok: false, error: READ_ONLY_ERROR };
  if (!isUuid(id)) return { ok: false, error: "Onbekende map." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("document_folders")
    .delete()
    .eq("id", id)
    .eq("household_id", ctx.household.id)
    .select("id");
  if (error) return { ok: false, error: folderError(error.code) };
  if (!data?.length) return { ok: false, error: "Deze map kan niet verwijderd worden." };
  revalidatePath("/archief");
  return { ok: true };
}
