"use server";

import { revalidatePath } from "next/cache";

import { isUuid, READ_ONLY_ERROR, writeContext, type ActionResult } from "@/lib/actions";
import { getCategoryNames } from "@/lib/data/categories";
import { attachToBill, validUpload, type UploadMeta } from "@/lib/data/documents";
import { parseDate, todayInBrussels } from "@/lib/dates";
import { extractInvoice, scanEnabled } from "@/lib/scan";
import { isOwnStoragePath, isScannable, toBillDraft, type BillDraft } from "@/lib/scan-draft";
import { createClient } from "@/lib/supabase/server";

const BUCKET = "documents";

export type ScanResponse =
  | { ok: true; draft: BillDraft | null; notice?: string }
  | { ok: false; error: string };

/** Leest een opgeladen factuur met Claude en geeft een voorinvulling terug. */
export async function scanUpload(file: UploadMeta): Promise<ScanResponse> {
  const ctx = await writeContext();
  if (!ctx) return { ok: false, error: READ_ONLY_ERROR };
  if (!validUpload(file, ctx.household.id)) return { ok: false, error: "Dit bestand kan niet gebruikt worden." };

  if (!scanEnabled()) {
    return { ok: true, draft: null, notice: "Automatisch invullen staat nog niet aan. Vul de gegevens zelf in; het bestand wordt wel bewaard." };
  }
  if (!isScannable(file.mime)) {
    return { ok: true, draft: null, notice: "Dit soort foto kan niet gelezen worden. Vul de gegevens zelf in; het bestand wordt wel bewaard." };
  }

  const supabase = await createClient();
  const { data: blob, error } = await supabase.storage.from(BUCKET).download(file.path);
  if (error || !blob) return { ok: false, error: "Het bestand kon niet geopend worden. Probeer opnieuw." };

  try {
    const categories = await getCategoryNames();
    const result = await extractInvoice({ data: Buffer.from(await blob.arrayBuffer()), mime: file.mime }, categories);
    if (!result) {
      return { ok: true, draft: null, notice: "Dit document kon niet gelezen worden. Vul de gegevens zelf in." };
    }
    const draft = toBillDraft(result, categories, todayInBrussels());
    const found = [draft.name, draft.amount].filter(Boolean).length;
    return {
      ok: true,
      draft,
      notice: found < 2 ? "Niet alles kon gelezen worden. Kijk de gegevens even na." : undefined,
    };
  } catch (e) {
    console.error("[scan]", e instanceof Error ? e.message : e);
    return { ok: true, draft: null, notice: "Het automatisch lezen lukte niet. Vul de gegevens zelf in; het bestand wordt wel bewaard." };
  }
}

/** Ruimt een opgeladen bestand op dat toch niet gebruikt wordt. */
export async function discardUpload(path: string): Promise<void> {
  const ctx = await writeContext();
  if (!ctx || !isOwnStoragePath(path, ctx.household.id)) return;
  const supabase = await createClient();
  // enkel weggooien als het nog niet aan iets gekoppeld is
  const { data } = await supabase.from("documents").select("id").eq("file_path", path).limit(1);
  if (data?.length) return;
  await supabase.storage.from(BUCKET).remove([path]);
}

export type NewDocument = UploadMeta & {
  title: string;
  folderId: string | null;
  documentDate: string;
  validUntil: string;
};

/** Nieuw document in het archief (in een map). */
export async function createDocument(input: NewDocument): Promise<ActionResult> {
  const ctx = await writeContext();
  if (!ctx) return { ok: false, error: READ_ONLY_ERROR };
  const hid = ctx.household.id;
  if (!validUpload(input, hid)) return { ok: false, error: "Dit bestand kan niet gebruikt worden." };
  if (input.folderId !== null && !isUuid(input.folderId)) return { ok: false, error: "Onbekende map." };

  const title = input.title.replace(/\s+/g, " ").trim();
  if (!title) return { ok: false, error: "Geef het document een titel." };
  if (title.length > 200) return { ok: false, error: "De titel is te lang (max. 200 tekens)." };
  const documentDate = input.documentDate ? parseDate(input.documentDate) : null;
  const validUntil = input.validUntil ? parseDate(input.validUntil) : null;
  if (input.documentDate && !documentDate) return { ok: false, error: "Kies een geldige datum." };
  if (input.validUntil && !validUntil) return { ok: false, error: "Kies een geldige einddatum." };

  const supabase = await createClient();
  let kind: "document" | "payslip" = "document";
  if (input.folderId) {
    const { data: folder } = await supabase
      .from("document_folders")
      .select("kind")
      .eq("id", input.folderId)
      .eq("household_id", hid)
      .maybeSingle();
    if (!folder) return { ok: false, error: "Onbekende map." };
    if (folder.kind === "payslips") kind = "payslip";
  }

  const { error } = await supabase.from("documents").insert({
    household_id: hid,
    kind,
    folder_id: input.folderId,
    title,
    document_date: documentDate,
    valid_until: validUntil,
    file_path: input.path,
    file_name: input.name || null,
    mime_type: input.mime,
    size_bytes: input.size,
  });
  if (error) {
    await supabase.storage.from(BUCKET).remove([input.path]);
    return { ok: false, error: "Opslaan mislukt. Probeer opnieuw." };
  }
  revalidatePath("/archief");
  return { ok: true };
}

/** Bestand toevoegen aan een bestaande factuur. */
export async function addBillAttachment(billId: string, file: UploadMeta): Promise<ActionResult> {
  const ctx = await writeContext();
  if (!ctx) return { ok: false, error: READ_ONLY_ERROR };
  const hid = ctx.household.id;
  if (!isUuid(billId)) return { ok: false, error: "Onbekende factuur." };
  if (!validUpload(file, hid)) return { ok: false, error: "Dit bestand kan niet gebruikt worden." };

  const supabase = await createClient();
  const { data: bill } = await supabase.from("bills").select("name").eq("id", billId).eq("household_id", hid).maybeSingle();
  if (!bill) return { ok: false, error: "Onbekende factuur." };
  const { error } = await attachToBill(supabase, hid, billId, bill.name, file);
  if (error) {
    await supabase.storage.from(BUCKET).remove([file.path]);
    return { ok: false, error: "Opslaan mislukt. Probeer opnieuw." };
  }
  revalidatePath(`/facturen/${billId}`);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Document of bijlage verwijderen (record + bestand). */
export async function deleteDocument(id: string): Promise<ActionResult> {
  const ctx = await writeContext();
  if (!ctx) return { ok: false, error: READ_ONLY_ERROR };
  if (!isUuid(id)) return { ok: false, error: "Onbekend document." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("documents")
    .delete()
    .eq("id", id)
    .eq("household_id", ctx.household.id)
    .select("file_path");
  if (error || !data?.length) return { ok: false, error: "Verwijderen mislukt. Probeer opnieuw." };
  await supabase.storage.from(BUCKET).remove(data.map((d) => d.file_path));
  revalidatePath("/", "layout");
  return { ok: true };
}
