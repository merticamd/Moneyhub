import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

import type { ScannableType, ScanResult } from "./scan-draft";

const ScanSchema = z.object({
  name: z.string().nullable(),
  amount: z.number().nullable(),
  due_date: z.string().nullable(),
  invoice_date: z.string().nullable(),
  structured_ref: z.string().nullable(),
  iban: z.string().nullable(),
  category: z.string().nullable(),
  note: z.string().nullable(),
});

export function scanEnabled(): boolean {
  return !!process.env.ANTHROPIC_API_KEY;
}

function systemPrompt(categories: string[]) {
  return `Je leest Belgische facturen, aanmaningen en betaalverzoeken voor een huishoudbudget-app en haalt de betaalgegevens eruit.

Velden:
- name: korte naam voor de kost zoals iemand ze in een lijst zou zetten, meestal de leverancier plus wat het is (bv. "Engie elektriciteit", "Proximus internet", "Huur januari"). Max. 60 tekens.
- amount: het bedrag dat nog betaald moet worden, in euro, als getal (bv. 185.4). Bij een aanrekening met voorschotten of tegoed: het te betalen saldo. Bij een terugbetaling of niets te betalen: 0.
- due_date: vervaldatum / uiterste betaaldatum als YYYY-MM-DD.
- invoice_date: factuurdatum als YYYY-MM-DD.
- structured_ref: de gestructureerde mededeling (+++123/4567/89012+++) of anders de vrije mededeling die bij de betaling moet.
- iban: het rekeningnummer waarnaar betaald moet worden (niet dat van de klant bij een domiciliëring).
- category: kies precies één van: ${categories.map((c) => `"${c}"`).join(", ")}.
- note: één korte zin met wat nuttig is om te onthouden, bv. "Domiciliëring: wordt automatisch afgehouden" of het klantnummer. Anders null.

Belgische notatie: 1.234,56 betekent duizend tweehonderdvierendertig euro zesenvijftig. Datums staan meestal als dag/maand/jaar.
Vul null in voor wat je niet met zekerheid op het document ziet; verzin niets. Is het document geen factuur of betaalverzoek, geef dan voor alles null behalve name.`;
}

/** Leest een factuur (PDF of foto) en geeft de gevonden betaalgegevens terug. */
export async function extractInvoice(file: { data: Buffer; mime: ScannableType }, categories: string[]): Promise<ScanResult | null> {
  const client = new Anthropic({ timeout: 90_000 });
  const data = file.data.toString("base64");
  const source: Anthropic.Beta.BetaContentBlockParam =
    file.mime === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
      : { type: "image", source: { type: "base64", media_type: file.mime, data } };

  const response = await client.beta.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: systemPrompt(categories),
    messages: [{ role: "user", content: [source, { type: "text", text: "Haal de betaalgegevens uit dit document." }] }],
    output_config: { effort: "medium", format: betaZodOutputFormat(ScanSchema) },
  });

  if (response.stop_reason === "refusal") return null;
  return response.parsed_output ?? null;
}
