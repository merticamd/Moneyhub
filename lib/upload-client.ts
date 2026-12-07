import { createClient } from "@/lib/supabase/client";
import { extensionFor, MAX_UPLOAD_BYTES, UPLOAD_TYPES } from "@/lib/scan-draft";

export type Uploaded = { path: string; mime: string; name: string; size: number };

const MAX_SIDE = 2000;

/** Foto's verkleinen naar JPEG (ook iPhone-HEIC in Safari); PDF's blijven zoals ze zijn. */
async function prepare(file: File): Promise<{ blob: Blob; mime: string }> {
  const isImage = file.type.startsWith("image/") || /\.(heic|heif)$/i.test(file.name);
  if (!isImage) return { blob: file, mime: file.type };
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    if (blob) return { blob, mime: "image/jpeg" };
  } catch {
    // browser kan dit formaat niet openen (bv. HEIC buiten Safari): origineel opladen
  }
  const mime = file.type || (/\.heif$/i.test(file.name) ? "image/heif" : "image/heic");
  return { blob: file, mime };
}

/** Laadt een bestand op in de privé-map van het huishouden. */
export async function uploadFile(file: File, householdId: string): Promise<Uploaded> {
  const { blob, mime } = await prepare(file);
  if (!UPLOAD_TYPES.includes(mime)) throw new Error("Kies een PDF of een foto (JPG, PNG, HEIC).");
  if (blob.size > MAX_UPLOAD_BYTES) throw new Error("Dit bestand is groter dan 10 MB.");

  const path = `${householdId}/${crypto.randomUUID()}.${extensionFor(mime)}`;
  const supabase = createClient();
  const { error } = await supabase.storage.from("documents").upload(path, blob, { contentType: mime, upsert: false });
  if (error) throw new Error("Opladen mislukt. Controleer je verbinding en probeer opnieuw.");
  return { path, mime, name: file.name.slice(0, 200), size: blob.size };
}
