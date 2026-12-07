import "server-only";

import type { createClient } from "@/lib/supabase/server";
import { isOwnStoragePath, MAX_UPLOAD_BYTES, UPLOAD_TYPES } from "@/lib/scan-draft";

type Client = Awaited<ReturnType<typeof createClient>>;

export type UploadMeta = { path: string; mime: string; name: string; size: number };

/** Leest de verborgen bijlage-velden uit een formulier; null als er geen (geldige) bijlage is. */
export function uploadFromForm(values: Record<string, string>, householdId: string): UploadMeta | null {
  const meta = {
    path: values.attachment_path ?? "",
    mime: values.attachment_mime ?? "",
    name: (values.attachment_name ?? "").slice(0, 200),
    size: Number(values.attachment_size ?? 0),
  };
  return validUpload(meta, householdId) ? meta : null;
}

export function validUpload(meta: UploadMeta, householdId: string): boolean {
  return (
    isOwnStoragePath(meta.path, householdId) &&
    UPLOAD_TYPES.includes(meta.mime) &&
    Number.isFinite(meta.size) &&
    meta.size > 0 &&
    meta.size <= MAX_UPLOAD_BYTES
  );
}

/** Koppelt een opgeladen bestand als factuurdocument aan een factuur. */
export async function attachToBill(supabase: Client, householdId: string, billId: string, title: string, file: UploadMeta) {
  return supabase.from("documents").insert({
    household_id: householdId,
    kind: "invoice",
    bill_id: billId,
    title: title.slice(0, 200) || "Factuur",
    file_path: file.path,
    file_name: file.name || null,
    mime_type: file.mime,
    size_bytes: file.size,
  });
}
