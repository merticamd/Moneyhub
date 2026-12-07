/**
 * Publieke Supabase-instellingen. Ondersteunt de nieuwe namen
 * (publishable key) en de oude (anon key).
 * Let op: NEXT_PUBLIC_-variabelen moeten letterlijk uitgeschreven worden,
 * anders vult Next.js ze niet in voor de browser.
 */
export function supabaseUrl(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error("NEXT_PUBLIC_SUPABASE_URL ontbreekt (zie .env.example).");
  return url;
}

export function supabasePublishableKey(): string {
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!key) {
    throw new Error("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ontbreekt (zie .env.example).");
  }
  return key;
}

/** Alleen server-side (cron, iCal). Nooit naar de browser sturen. */
export function supabaseSecretKey(): string {
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY ontbreekt (zie .env.example).");
  return key;
}
