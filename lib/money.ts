/**
 * Bedragen rekenen we in centen (integers). Pas bij weergave formatteren.
 */
const euroFormatter = new Intl.NumberFormat("nl-BE", { style: "currency", currency: "EUR" });

/** € 1.234,56 (nl-BE). */
export function formatEuro(cents: number): string {
  return euroFormatter.format(cents / 100);
}

/** Bedrag uit de database (numeric komt als number of string) naar centen. */
export function toCents(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === "") return 0;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

/** Centen naar een string voor een numeric-kolom ("1234.56"), zonder float-afronding. */
export function centsToDecimal(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(cents));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/**
 * Leest een bedrag zoals een gebruiker het typt: "1.234,56", "1234,5",
 * "€ 12", "12.50", "1 234,00". Geeft centen terug, of null als het geen
 * geldig bedrag is.
 */
export function parseAmount(input: string): number | null {
  let s = input.replace(/€|eur/gi, "").replace(/[\s  ]/g, "").trim();
  if (s === "") return null;
  let negative = false;
  if (s.startsWith("-")) {
    negative = true;
    s = s.slice(1);
  }
  if (!/^[\d.,]+$/.test(s)) return null;

  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  let intPart: string;
  let fracPart = "";

  if (lastComma >= 0 && lastDot >= 0) {
    // Beide aanwezig: het laatste teken is het decimaalteken
    const dec = Math.max(lastComma, lastDot);
    intPart = s.slice(0, dec).replace(/[.,]/g, "");
    fracPart = s.slice(dec + 1);
  } else if (lastComma >= 0) {
    // Alleen komma: decimaalteken (Belgisch), tenzij het duidelijk duizendtallen zijn
    const parts = s.split(",");
    if (parts.length > 2) {
      if (!parts.slice(1).every((p) => p.length === 3)) return null;
      intPart = parts.join("");
    } else {
      intPart = parts[0];
      fracPart = parts[1];
    }
  } else if (lastDot >= 0) {
    // Alleen punt: "1.234" = duizendtal, "12.5" of "12.50" = decimaal
    const parts = s.split(".");
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      if (!parts.slice(1).every((p) => p.length === 3)) return null;
      intPart = parts.join("");
    } else {
      intPart = parts[0];
      fracPart = parts[1] ?? "";
    }
  } else {
    intPart = s;
  }

  if (intPart === "") intPart = "0";
  if (!/^\d+$/.test(intPart) || !/^\d{0,2}$/.test(fracPart)) return null;
  const cents = Number(intPart) * 100 + Number(fracPart.padEnd(2, "0") || "0");
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}

/** Centen naar invoerformaat voor een formulierveld: 123456 → "1234,56". */
export function centsToInput(cents: number): string {
  return centsToDecimal(cents).replace(".", ",");
}

export function sumCents(values: number[]): number {
  return values.reduce((t, v) => t + v, 0);
}
