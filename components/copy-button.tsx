"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={`${label} kopiëren`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value.replace(/\s/g, ""));
          setDone(true);
          toast.success(`${label} gekopieerd`);
          setTimeout(() => setDone(false), 1500);
        } catch {
          toast.error("Kopiëren lukte niet");
        }
      }}
      className="text-primary hover:bg-accent flex size-11 shrink-0 items-center justify-center rounded-xl"
    >
      {done ? <Check className="size-[18px]" /> : <Copy className="size-[18px]" />}
    </button>
  );
}
