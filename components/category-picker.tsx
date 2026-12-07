"use client";

import { Settings2 } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

/** Categoriekeuze als chips; de lijst komt uit Instellingen › Categorieën. */
export function CategoryPicker({
  categories,
  value,
  onChange,
  error,
}: {
  categories: string[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  // Een oude categorie die intussen hernoemd of verwijderd is, blijft kiesbaar
  const options = categories.includes(value) ? categories : [...categories, value];

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-semibold">Categorie</legend>
      <input type="hidden" name="category" value={value} />
      <div className="flex flex-wrap gap-2">
        {options.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={value === c}
            onClick={() => onChange(c)}
            className={cn(
              "h-11 rounded-full border-[1.5px] px-3.5 text-sm font-medium",
              value === c ? "border-primary bg-secondary text-secondary-foreground" : "border-input bg-card text-foreground",
            )}
          >
            {c}
          </button>
        ))}
      </div>
      <Link
        href="/instellingen#categorieen"
        className="text-muted-foreground inline-flex w-fit items-center gap-1.5 py-1 text-[13px] underline-offset-2 hover:underline"
      >
        <Settings2 className="size-3.5" aria-hidden />
        Categorieën aanpassen
      </Link>
      {error ? <p className="text-destructive text-[13px]">{error}</p> : null}
    </fieldset>
  );
}
