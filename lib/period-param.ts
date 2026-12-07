import { io } from "next/cache";

import { currentPeriod, isValidPeriod } from "@/lib/dates";

/** ?m=YYYY-MM uit de URL, anders de huidige maand (Brussel). */
export async function periodParam(raw: string | string[] | undefined): Promise<string> {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (v && isValidPeriod(v)) return v;
  await io(); // "deze maand" hangt van de klok af: per request bepalen
  return currentPeriod();
}

export function stringParam(raw: string | string[] | undefined): string {
  return (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? "";
}
