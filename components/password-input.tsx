"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type ComponentProps } from "react";

import { cn } from "@/lib/utils";

/** Wachtwoordveld met knop om het wachtwoord te tonen of te verbergen. */
export function PasswordInput({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <div
      className={cn(
        "border-input bg-card focus-within:border-ring focus-within:ring-ring/50 flex h-12 items-center rounded-xl border-[1.5px] pl-3.5 focus-within:ring-[3px]",
        "has-[input[aria-invalid=true]]:border-destructive",
        className,
      )}
    >
      <input
        type={visible ? "text" : "password"}
        className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent text-base outline-none"
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Wachtwoord verbergen" : "Wachtwoord tonen"}
        className="text-muted-foreground hover:text-foreground flex size-11 items-center justify-center"
      >
        {visible ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
      </button>
    </div>
  );
}
