import { connection } from "next/server";

import { isAuthorizedCron } from "@/lib/cron";
import { generateRecurring } from "@/lib/data/recurring";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Dagelijks (Vercel Cron): vaste kosten en inkomsten aanvullen tot 12 maanden
 * vooruit, voor alle huishoudens. De app doet dit ook bij elk bezoek; deze
 * route zorgt dat ook de agenda-feed vooruit gevuld blijft.
 */
export async function GET(request: Request) {
  await connection();
  if (!isAuthorizedCron(request)) return new Response("Niet toegestaan", { status: 401 });
  if (!process.env.SUPABASE_SECRET_KEY && !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return Response.json({ ok: false, reason: "SUPABASE_SECRET_KEY ontbreekt" }, { status: 503 });
  }

  const supabase = createAdminClient();
  const { data: households, error } = await supabase.from("households").select("id").limit(10000);
  if (error) return Response.json({ ok: false, reason: error.message }, { status: 500 });

  let bills = 0;
  let income = 0;
  const failed: string[] = [];
  for (const h of households ?? []) {
    try {
      const r = await generateRecurring(supabase, h.id);
      bills += r.bills;
      income += r.income;
    } catch {
      failed.push(h.id);
    }
  }
  return Response.json({ ok: failed.length === 0, households: households?.length ?? 0, bills, income, failed: failed.length });
}
