"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { toast } from "sonner";

const MESSAGES: Record<string, string> = {
  bewaard: "Opgeslagen",
  verwijderd: "Verwijderd",
  wachtwoord: "Je wachtwoord is ingesteld",
};

/** Toont een korte melding voor ?bewaard=1 e.d. en haalt de parameter weg. */
export function FlashToast() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const hit = Object.keys(MESSAGES).find((k) => params.has(k));
    if (!hit) return;
    toast.success(MESSAGES[hit]);
    const next = new URLSearchParams(params);
    for (const k of Object.keys(MESSAGES)) next.delete(k);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [params, pathname, router]);

  return null;
}
