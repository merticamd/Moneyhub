"use client";

import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addCategory, deleteCategory, renameCategory } from "./actions";

type Category = { id: string; name: string };
type Mode = { kind: "rename" | "delete"; id: string } | null;

/** Lijst van categorieën: toevoegen, hernoemen en verwijderen. */
export function CategorySettings({ categories, writable }: { categories: Category[]; writable: boolean }) {
  const [mode, setMode] = useState<Mode>(null);
  const [newName, setNewName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Nog geen tabel (update niet uitgevoerd): dan zijn de id's leeg
  const ready = categories.every((c) => c.id);

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, done: string, after?: () => void) {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        setError(res.error ?? "Dat lukte niet.");
        return;
      }
      toast.success(done);
      setMode(null);
      after?.();
    });
  }

  if (!ready) {
    return (
      <p className="text-muted-foreground text-sm">
        Voer eerst de laatste database-update uit in Supabase om je categorieën te kunnen aanpassen.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="divide-border -mx-1 flex flex-col divide-y">
        {categories.map((c) => {
          const locked = c.name === "Overig";
          if (mode?.id === c.id && mode.kind === "rename") {
            return (
              <li key={c.id} className="px-1 py-2">
                <form
                  className="flex items-center gap-2"
                  action={(fd) =>
                    run(() => renameCategory(c.id, String(fd.get("name") ?? "")), "Categorie hernoemd")
                  }
                >
                  <Input
                    name="name"
                    aria-label={`Nieuwe naam voor ${c.name}`}
                    defaultValue={c.name}
                    maxLength={40}
                    autoFocus
                    disabled={pending}
                    className="min-w-0 flex-1"
                  />
                  <Button type="submit" size="icon" aria-label="Opslaan" disabled={pending}>
                    <Check />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    aria-label="Annuleren"
                    onClick={() => (setMode(null), setError(null))}
                  >
                    <X />
                  </Button>
                </form>
              </li>
            );
          }
          if (mode?.id === c.id && mode.kind === "delete") {
            return (
              <li key={c.id} className="bg-danger-soft my-1 flex flex-col gap-2 rounded-xl p-3">
                <p className="text-danger-soft-foreground text-sm font-medium">
                  “{c.name}” verwijderen? Facturen en vaste kosten in deze categorie komen bij “Overig”.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Button type="button" variant="outline" onClick={() => (setMode(null), setError(null))}>
                    Annuleren
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={pending}
                    onClick={() => run(() => deleteCategory(c.id), "Categorie verwijderd")}
                  >
                    Verwijderen
                  </Button>
                </div>
              </li>
            );
          }
          return (
            <li key={c.id} className="flex min-h-12 items-center gap-1 px-1">
              <span className="min-w-0 flex-1 truncate text-[15px]">{c.name}</span>
              {locked ? (
                <span className="text-muted-foreground text-xs">vast</span>
              ) : writable ? (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`${c.name} hernoemen`}
                    onClick={() => (setMode({ kind: "rename", id: c.id }), setError(null))}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`${c.name} verwijderen`}
                    className="text-destructive"
                    onClick={() => (setMode({ kind: "delete", id: c.id }), setError(null))}
                  >
                    <Trash2 />
                  </Button>
                </>
              ) : null}
            </li>
          );
        })}
      </ul>

      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}

      {writable ? (
        <form
          className="flex items-center gap-2"
          action={() => run(() => addCategory(newName), "Categorie toegevoegd", () => setNewName(""))}
        >
          <Input
            aria-label="Nieuwe categorie"
            placeholder="Nieuwe categorie"
            value={newName}
            onChange={(ev) => setNewName(ev.target.value)}
            maxLength={40}
            disabled={pending}
            className="min-w-0 flex-1"
          />
          <Button type="submit" disabled={pending || !newName.trim()}>
            <Plus />
            Voeg toe
          </Button>
        </form>
      ) : null}
    </div>
  );
}
