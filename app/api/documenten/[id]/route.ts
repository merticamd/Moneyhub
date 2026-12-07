import { connection, NextResponse } from "next/server";

import { isUuid } from "@/lib/actions";
import { createClient } from "@/lib/supabase/server";

/**
 * Opent een document: controleert via RLS of je het mag zien en stuurt door
 * naar een tijdelijke link (1 minuut) naar het bestand in de privé-opslag.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/documenten/[id]">) {
  await connection();
  const { id } = await ctx.params;
  if (!isUuid(id)) return new Response("Niet gevonden", { status: 404 });

  const supabase = await createClient();
  const { data: doc } = await supabase.from("documents").select("file_path, file_name").eq("id", id).maybeSingle();
  if (!doc) return new Response("Niet gevonden", { status: 404 });

  const download = new URL(request.url).searchParams.has("download") ? doc.file_name || true : undefined;
  const { data, error } = await supabase.storage.from("documents").createSignedUrl(doc.file_path, 60, { download });
  if (error || !data) return new Response("Tijdelijk niet beschikbaar", { status: 503 });
  return NextResponse.redirect(data.signedUrl);
}
