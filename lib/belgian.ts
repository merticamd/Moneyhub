/**
 * Belgische betaalgegevens: gestructureerde mededeling en IBAN.
 * Ongeldig = waarschuwing in het formulier, nooit blokkeren.
 */

/** Alleen de 12 cijfers, of null als het er geen 12 zijn. */
export function structuredRefDigits(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  return digits.length === 12 ? digits : null;
}

/** Modulo-97: laatste 2 cijfers = eerste 10 cijfers mod 97 (0 → 97). */
export function isValidStructuredRef(input: string): boolean {
  const digits = structuredRefDigits(input);
  if (!digits) return false;
  const base = Number(digits.slice(0, 10));
  const check = Number(digits.slice(10));
  const expected = base % 97 === 0 ? 97 : base % 97;
  return check === expected;
}

/** "090933755493" → "+++090/9337/55493+++"; anders de invoer ongewijzigd. */
export function formatStructuredRef(input: string): string {
  const digits = structuredRefDigits(input);
  if (!digits) return input.trim();
  return `+++${digits.slice(0, 3)}/${digits.slice(3, 7)}/${digits.slice(7)}+++`;
}

/** Spaties weg, hoofdletters. */
export function normalizeIban(input: string): string {
  return input.replace(/[\s-]/g, "").toUpperCase();
}

/** IBAN-controle (ISO 13616, mod 97 = 1), met lengtecontrole voor BE en NL. */
export function isValidIban(input: string): boolean {
  const iban = normalizeIban(input);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) return false;
  const lengths: Record<string, number> = { BE: 16, NL: 18, FR: 27, DE: 22, LU: 20 };
  const expectedLength = lengths[iban.slice(0, 2)];
  if (expectedLength && iban.length !== expectedLength) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) {
    const value = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const digit of value) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

/** "BE71096123456769" → "BE71 0961 2345 6769". */
export function formatIban(input: string): string {
  return normalizeIban(input).replace(/(.{4})/g, "$1 ").trim();
}
