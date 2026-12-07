import { createClient } from "@supabase/supabase-js";
import { connection } from "next/server";

import { supabasePublishableKey, supabaseUrl } from "@/lib/env";
import { buildIcs } from "@/lib/ical";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Agenda-abonnement: /api/ical/{token}.ics. Openbaar (agenda-apps loggen niet
 * in); het lange geheime token is de toegang. De databasefunctie ical_feed
 * geeft enkel open facturen van het huishouden van dat token.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/ical/[token]">) {
  await connection();
  const { token: raw } = await ctx.params;
  const token = raw.replace(/\.ics$/i, "");
  if (!/^[a-f0-9]{32,128}$/i.test(token)) return new Response("Niet gevonden", { status: 404 });

  const supabase = createClient<Database>(supabaseUrl(), supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.rpc("ical_feed", { p_token: token });
  if (error) return new Response("Tijdelijk niet beschikbaar", { status: 503 });

  // ongeldig/ingetrokken token of geen open facturen: lege agenda (verraadt niets)
  const rows = data ?? [];
  const body = buildIcs(rows, {
    calendarName: rows[0] ? `Moneyhub · ${rows[0].household_name}` : "Moneyhub",
    stamp: stamp(),
    appUrl: new URL(request.url).origin,
  });
  return new Response(body, headers());
}

function stamp() {
  return new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function headers(): ResponseInit {
  return {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": 'inline; filename="moneyhub.ics"',
      "cache-control": "private, max-age=900",
      "x-robots-tag": "noindex",
    },
  };
}
