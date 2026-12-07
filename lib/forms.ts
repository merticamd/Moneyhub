import { formatIban, formatStructuredRef, isValidIban, isValidStructuredRef, normalizeIban } from "./belgian";
import { isValidPeriod, parseDate, periodOf } from "./dates";
import { centsToDecimal, parseAmount } from "./money";
import { FREQUENCIES, type Frequency } from "./types";

export type FieldErrors = Record<string, string>;

type Result<T> = { ok: true; data: T; warnings: FieldErrors } | { ok: false; errors: FieldErrors; warnings: FieldErrors };

export type BillInput = {
  name: string;
  amount: string; // numeric als string, bv. "185.00"
  due_date: string;
  invoice_date: string | null;
  category: string;
  structured_ref: string | null;
  iban: string | null;
  note: string | null;
  via_visa: boolean;
};

const get = (src: Record<string, unknown>, key: string) => String(src[key] ?? "").trim();
const optional = (s: string) => (s === "" ? null : s);

/** Valideert het factuurformulier. Mededeling/IBAN geven alleen waarschuwingen. */
export function parseBillInput(src: Record<string, unknown>): Result<BillInput> {
  const errors: FieldErrors = {};
  const warnings: FieldErrors = {};

  const name = get(src, "name");
  if (!name) errors.name = "Vul een naam in.";
  else if (name.length > 120) errors.name = "Maximaal 120 tekens.";

  const cents = parseAmount(get(src, "amount"));
  if (cents === null) errors.amount = "Vul een geldig bedrag in, bv. 185,00.";
  else if (cents < 0) errors.amount = "Het bedrag kan niet negatief zijn.";
  else if (cents > 9_999_999_999) errors.amount = "Dat bedrag is te groot.";

  const due = parseDate(get(src, "due_date"));
  if (!due) errors.due_date = "Kies een geldige vervaldatum.";

  const invoiceRaw = get(src, "invoice_date");
  const invoice = invoiceRaw ? parseDate(invoiceRaw) : null;
  if (invoiceRaw && !invoice) errors.invoice_date = "Kies een geldige factuurdatum.";

  const categoryParsed = parseCategoryName(get(src, "category") || "Overig");
  const category = categoryParsed.ok ? categoryParsed.name : null;
  if (!category) errors.category = "Kies een categorie.";

  const refRaw = get(src, "structured_ref");
  let structured_ref: string | null = null;
  if (refRaw) {
    if (isValidStructuredRef(refRaw)) structured_ref = formatStructuredRef(refRaw);
    else {
      structured_ref = refRaw;
      // vrije mededeling (geen 12 cijfers) is toegestaan; een foute gestructureerde niet stil laten passeren
      if (refRaw.replace(/\D/g, "").length >= 10) warnings.structured_ref = "Deze gestructureerde mededeling klopt niet (controlegetal).";
    }
  }

  const ibanRaw = get(src, "iban");
  let iban: string | null = null;
  if (ibanRaw) {
    iban = isValidIban(ibanRaw) ? formatIban(ibanRaw) : normalizeIban(ibanRaw);
    if (!isValidIban(ibanRaw)) warnings.iban = "Dit IBAN lijkt niet te kloppen. Controleer het even.";
  }

  const note = get(src, "note");
  if (note.length > 1000) errors.note = "Maximaal 1000 tekens.";

  if (Object.keys(errors).length > 0) return { ok: false, errors, warnings };
  return {
    ok: true,
    warnings,
    data: {
      name,
      amount: centsToDecimal(cents!),
      due_date: due!,
      invoice_date: invoice,
      category: category!,
      structured_ref,
      iban,
      note: optional(note),
      via_visa: isChecked(src, "via_visa"),
    },
  };
}

/** Checkbox uit een formulier: "on" / "true" / "1". */
export function isChecked(src: Record<string, unknown>, key: string): boolean {
  const v = String(src[key] ?? "").toLowerCase();
  return v === "on" || v === "true" || v === "1";
}

export type RecurringInput = {
  frequency: Frequency;
  day_of_month: number;
  start_period: string;
  end_period: string | null;
  amount_is_estimate: boolean;
};

/**
 * Velden van het vinkje "Terugkerende kost". `dueDate` is de (gevalideerde)
 * vervaldatum van de factuur: daaruit volgen standaard dag en startmaand.
 */
export function parseRecurringInput(
  src: Record<string, unknown>,
  dueDate: string,
): { ok: true; data: RecurringInput } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const freqRaw = get(src, "frequency") || "monthly";
  const frequency = (FREQUENCIES as readonly string[]).includes(freqRaw) ? (freqRaw as Frequency) : null;
  if (!frequency) errors.frequency = "Kies een frequentie.";

  const dayRaw = get(src, "day_of_month");
  const day = dayRaw === "" ? Number(dueDate.slice(8, 10)) : Number(dayRaw);
  if (!Number.isInteger(day) || day < 1 || day > 31) errors.day_of_month = "Kies een dag tussen 1 en 31.";

  const start_period = periodOf(dueDate);
  const endRaw = get(src, "end_date");
  let end_period: string | null = null;
  if (endRaw) {
    const end = parseDate(endRaw) ?? (isValidPeriod(endRaw) ? `${endRaw}-01` : null);
    if (!end) errors.end_date = "Kies een geldige einddatum.";
    else if (periodOf(end) < start_period) errors.end_date = "De einddatum ligt vóór de eerste vervaldag.";
    else end_period = periodOf(end);
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    data: { frequency: frequency!, day_of_month: day, start_period, end_period, amount_is_estimate: isChecked(src, "amount_is_estimate") },
  };
}

export type IncomeInput = { description: string; amount: string; received_on: string };

export function parseIncomeInput(src: Record<string, unknown>): Result<IncomeInput> {
  const errors: FieldErrors = {};
  const description = get(src, "description");
  if (!description) errors.description = "Vul een omschrijving in.";
  else if (description.length > 120) errors.description = "Maximaal 120 tekens.";
  const cents = parseAmount(get(src, "amount"));
  if (cents === null || cents < 0) errors.amount = "Vul een geldig bedrag in, bv. 2.900,00.";
  const date = parseDate(get(src, "received_on"));
  if (!date) errors.received_on = "Kies een geldige datum.";
  if (Object.keys(errors).length > 0) return { ok: false, errors, warnings: {} };
  return { ok: true, warnings: {}, data: { description, amount: centsToDecimal(cents!), received_on: date! } };
}

/** Optioneel startsaldo: leeg = null. */
export function parseOptionalAmount(raw: string): { ok: true; value: string | null } | { ok: false } {
  if (raw.trim() === "") return { ok: true, value: null };
  const cents = parseAmount(raw);
  return cents === null ? { ok: false } : { ok: true, value: centsToDecimal(cents) };
}

/** Naam van een categorie: verplicht, max. 40 tekens, spaties opgeschoond. */
export function parseCategoryName(raw: string): { ok: true; name: string } | { ok: false; error: string } {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) return { ok: false, error: "Geef de categorie een naam." };
  if (name.length > 40) return { ok: false, error: "Maximaal 40 tekens." };
  return { ok: true, name };
}

export function parseFolderName(raw: string): { ok: true; name: string } | { ok: false; error: string } {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) return { ok: false, error: "Geef de map een naam." };
  if (name.length > 80) return { ok: false, error: "Maximaal 80 tekens." };
  if (/[/\\]/.test(name)) return { ok: false, error: "Gebruik geen / of \\ in een mapnaam." };
  return { ok: true, name };
}
