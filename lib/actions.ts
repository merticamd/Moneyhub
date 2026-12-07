import "server-only";

import { canWrite, requireSessionContext, type SessionContext } from "@/lib/household";

export type ActionResult = { ok: true } | { ok: false; error: string };

export const READ_ONLY_ERROR = "Je hebt alleen leesrechten in dit huishouden.";

/** Sessiecontext voor een schrijfactie; null als de gebruiker alleen mag lezen. */
export async function writeContext(): Promise<SessionContext | null> {
  const ctx = await requireSessionContext();
  return canWrite(ctx.household.role) ? ctx : null;
}

export function isUuid(v: unknown): v is string {
  return typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}
