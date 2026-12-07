import { formatIban, formatStructuredRef, isValidIban, isValidStructuredRef } from "./belgian";
import { isValidIsoDate } from "./dates";
import { centsToInput } from "./money";

/** Wat Claude uit een factuur haalt (alles optioneel: niet gevonden = null). */
export type ScanResult = {
  name: string | null;
  amount: number | null;
  due_date: string | null;
  invoice_date: string | null;
  structured_ref: string | null;
  iban: string | null;
  category: string | null;
  note: string | null;
};

/** Voorinvulling voor het factuurformulier (alle velden als tekst). */
export type BillDraft = {
  name: string;
  amount: string;
  due_date: string;
  invoice_date: string;
  category: string;
  structured_ref: string;
  iban: string;
  note: string;
};

const clean = (s: string | null | undefined, max: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/**
 * Zet het scanresultaat om naar formulierwaarden en houdt enkel bij wat klopt:
 * ongeldige datums of bedragen worden leeg gelaten zodat je ze zelf invult.
 */
export function toBillDraft(r: ScanResult, categories: string[], fallbackDueDate: string): BillDraft {
  const cents = typeof r.amount === "number" && Number.isFinite(r.amount) && r.amount >= 0 && r.amount < 100_000_000
    ? Math.round(r.amount * 100)
    : null;
  const due = r.due_date && isValidIsoDate(r.due_date) ? r.due_date : "";
  const invoice = r.invoice_date && isValidIsoDate(r.invoice_date) ? r.invoice_date : "";

  const ref = clean(r.structured_ref, 60);
  const iban = clean(r.iban, 40);
  const category =
    categories.find((c) => c.toLocaleLowerCase("nl-BE") === clean(r.category, 40).toLocaleLowerCase("nl-BE")) ?? "Overig";

  return {
    name: clean(r.name, 120),
    amount: cents === null ? "" : centsToInput(cents),
    // geen vervaldatum gevonden: factuurdatum, anders vandaag
    due_date: due || invoice || fallbackDueDate,
    invoice_date: invoice,
    category,
    structured_ref: ref && isValidStructuredRef(ref) ? formatStructuredRef(ref) : ref,
    iban: iban && isValidIban(iban) ? formatIban(iban) : iban,
    note: clean(r.note, 300),
  };
}

/** Bestandstypes die Claude kan lezen. */
export const SCANNABLE_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export type ScannableType = (typeof SCANNABLE_TYPES)[number];

export function isScannable(mime: string | null | undefined): mime is ScannableType {
  return !!mime && (SCANNABLE_TYPES as readonly string[]).includes(mime);
}

/** Toegelaten in de opslag (zelfde lijst als de bucket). */
export const UPLOAD_TYPES = [...SCANNABLE_TYPES.filter((t) => t !== "image/gif"), "image/heic", "image/heif"];
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export function extensionFor(mime: string): string {
  const map: Record<string, string> = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/heic": "heic",
    "image/heif": "heif",
  };
  return map[mime] ?? "bin";
}

/** Pad in de bucket moet in de map van het eigen huishouden liggen. */
export function isOwnStoragePath(path: string, householdId: string): boolean {
  return new RegExp(`^${householdId}/[0-9a-f-]{36}\\.(pdf|jpg|png|webp|heic|heif)$`).test(path);
}
