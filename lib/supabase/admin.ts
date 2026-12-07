import "server-only";

import { createClient } from "@supabase/supabase-js";

import { supabaseSecretKey, supabaseUrl } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * Client met de secret key: omzeilt RLS. Alleen gebruiken in server-routes
 * die zelf de toegang controleren (cron met CRON_SECRET, iCal met token).
 */
export function createAdminClient() {
  return createClient<Database>(supabaseUrl(), supabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
