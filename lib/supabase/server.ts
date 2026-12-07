import "server-only";

import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";

import { supabasePublishableKey, supabaseUrl } from "@/lib/env";
import type { Database } from "./database.types";

/** Supabase-client voor Server Components, Server Actions en Route Handlers. */
export async function createClient() {
  const cookieStore = await cookies();
  // De client leest de klok (sessie-verval): altijd per request, nooit in een prerender.
  await io();

  return createServerClient<Database>(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Aangeroepen vanuit een Server Component: cookies kunnen daar niet
          // gezet worden. De proxy ververst de sessie al.
        }
      },
    },
  });
}
