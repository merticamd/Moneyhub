"use client";

import { cn } from "@/lib/utils";

/** Grote aan/uit-rij (min. 44 px) met titel en uitleg; stuurt "on" mee in het formulier. */
export function SwitchRow({
  name,
  title,
  description,
  checked,
  onChange,
  disabled,
}: {
  name: string;
  title: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      className={cn(
        "bg-card flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-[1.5px] px-3.5 py-2.5",
        checked ? "border-primary" : "border-input",
        disabled && "cursor-not-allowed opacity-60",
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold">{title}</span>
        {description ? <span className="text-muted-foreground block text-[13px]">{description}</span> : null}
      </span>
      <input
        type="checkbox"
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={cn(
          "relative h-7 w-12 shrink-0 rounded-full transition-colors peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50",
          checked ? "bg-primary" : "bg-[#CBD8D4] dark:bg-[#4A5E58]",
        )}
      >
        <span
          className={cn(
            "absolute top-1 size-5 rounded-full bg-white shadow transition-all",
            checked ? "left-6" : "left-1",
          )}
        />
      </span>
    </label>
  );
}
