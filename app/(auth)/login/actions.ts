"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { safeNextPath } from "@/lib/safe-redirect";
import { createClient } from "@/lib/supabase/server";

export type AuthState = {
  error?: string;
  /** Na versturen van een mail: wat de gebruiker te zien krijgt. */
  sent?: string;
  /** Na het versturen van een code: e-mailadres voor de codestap. */
  codeFor?: string;
  values?: { email?: string; name?: string };
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

async function siteOrigin() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

function translate(message: string, status?: number, kind: "auth" | "code" = "auth"): string {
  // Ruwe fout in de serverlogs (Vercel → Logs), zonder wachtwoorden of e-mail
  console.error("[auth]", kind, status, message);
  if (/invalid api key|no api key|jwt|apikey/i.test(message) || status === 401)
    return "De app is niet goed verbonden met Supabase (adres of sleutel in Vercel klopt niet).";
  if (status === 429 || /rate limit|too many/i.test(message)) return "Te veel pogingen. Wacht even en probeer opnieuw.";
  if (/invalid login credentials/i.test(message)) return "E-mailadres of wachtwoord klopt niet.";
  if (/email not confirmed/i.test(message)) return "Bevestig eerst je e-mailadres via de link in je mailbox.";
  if (/password should be at least|weak password/i.test(message)) return `Kies een sterker wachtwoord (minstens ${MIN_PASSWORD} tekens).`;
  if (/already registered|already exists/i.test(message)) return "Er bestaat al een account met dit e-mailadres. Log in of herstel je wachtwoord.";
  if (kind === "code" && /expired|invalid/i.test(message)) return "Deze code is ongeldig of verlopen. Vraag een nieuwe aan.";
  return "Er ging iets mis. Probeer het later opnieuw.";
}

function readEmail(formData: FormData) {
  return String(formData.get("email") ?? "").trim().toLowerCase();
}

export async function signInWithPassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = readEmail(formData);
  const password = String(formData.get("password") ?? "");
  const next = safeNextPath(String(formData.get("next") ?? "/"));
  if (!EMAIL_RE.test(email) || !password) {
    return { error: "Vul je e-mailadres en wachtwoord in.", values: { email } };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: translate(error.message, error.status), values: { email } };
  redirect(next);
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = readEmail(formData);
  const name = String(formData.get("name") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const values = { email, name };
  if (!name) return { error: "Vul je naam in.", values };
  if (!EMAIL_RE.test(email)) return { error: "Vul een geldig e-mailadres in.", values };
  if (password.length < MIN_PASSWORD) return { error: `Je wachtwoord moet minstens ${MIN_PASSWORD} tekens hebben.`, values };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: name },
      emailRedirectTo: `${await siteOrigin()}/auth/confirm`,
    },
  });
  if (error) return { error: translate(error.message, error.status), values };

  // Staat e-mailbevestiging uit, dan is de gebruiker meteen ingelogd.
  if (data.session) redirect("/");
  return {
    sent: `We stuurden een bevestigingsmail naar ${email}. Tik op de link, daarna kan je inloggen met je wachtwoord.`,
  };
}

export async function requestPasswordReset(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = readEmail(formData);
  if (!EMAIL_RE.test(email)) return { error: "Vul een geldig e-mailadres in.", values: { email } };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await siteOrigin()}/auth/confirm?next=/wachtwoord-instellen`,
  });
  if (error && error.status === 429) return { error: translate(error.message, error.status), values: { email } };
  // Altijd hetzelfde antwoord, zodat niet te achterhalen valt welke adressen een account hebben.
  return { sent: `Als er een account bestaat voor ${email}, staat er nu een herstellink in je mailbox.` };
}

export async function sendLoginCode(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = readEmail(formData);
  const next = safeNextPath(String(formData.get("next") ?? "/"));
  if (!EMAIL_RE.test(email)) return { error: "Vul een geldig e-mailadres in.", values: { email } };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: `${await siteOrigin()}/auth/confirm?next=${encodeURIComponent(next)}`,
    },
  });
  // Geen account? Zelfde antwoord als bij succes (geen accounts verraden).
  if (error && error.status === 429) return { error: translate(error.message, error.status), values: { email } };
  return { codeFor: email };
}

export async function verifyLoginCode(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = readEmail(formData);
  const token = String(formData.get("code") ?? "").replace(/\s/g, "");
  const next = safeNextPath(String(formData.get("next") ?? "/"));
  if (!/^\d{6,10}$/.test(token)) return { codeFor: email, error: "Vul de code uit de e-mail in (alleen cijfers)." };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error) return { codeFor: email, error: translate(error.message, error.status, "code") };
  redirect(next);
}
