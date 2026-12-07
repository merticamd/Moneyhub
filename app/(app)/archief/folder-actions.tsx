"use client";

import { FolderPlus, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createFolder, deleteFolder, renameFolder } from "./actions";

type Mode = null | "new" | "rename" | "delete";

/**
 * Knoppen onder de mappenlijst: nieuwe (sub)map, en voor de huidige map
 * hernoemen en verwijderen (niet voor systeemmappen).
 */
export function FolderActions({
  parentId,
  current,
  canDelete,
  parentHref,
}: {
  parentId: string | null;
  current: { id: string; name: string; is_system: boolean } | null;
  canDelete: boolean;
  parentHref: string;
}) {
  const [mode, setMode] = useState<Mode>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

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

  if (mode === "new" || mode === "rename") {
    const isNew = mode === "new";
    return (
      <form
        className="bg-card flex flex-col gap-3 rounded-2xl border p-4"
        action={(fd) => {
          const name = String(fd.get("name") ?? "");
          if (isNew) run(() => createFolder(parentId, name), "Map aangemaakt");
          else if (current) run(() => renameFolder(current.id, name), "Map hernoemd");
        }}
      >
        <label htmlFor="folder-name" className="text-sm font-semibold">
          {isNew ? (current ? `Nieuwe submap in ${current.name}` : "Nieuwe map") : "Map hernoemen"}
        </label>
        <Input
          id="folder-name"
          name="name"
          autoFocus
          maxLength={80}
          defaultValue={isNew ? "" : current?.name}
          placeholder="bv. Autoverzekering"
          disabled={pending}
        />
        {error ? (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" onClick={() => (setMode(null), setError(null))}>
            Annuleren
          </Button>
          <Button type="submit" disabled={pending}>
            {isNew ? "Aanmaken" : "Opslaan"}
          </Button>
        </div>
      </form>
    );
  }

  if (mode === "delete" && current) {
    return (
      <div className="bg-danger-soft flex flex-col gap-3 rounded-2xl p-4">
        <p className="text-danger-soft-foreground text-sm font-medium">
          Map “{current.name}” en alle lege submappen verwijderen?
        </p>
        {error ? (
          <p role="alert" className="text-danger-soft-foreground text-sm">
            {error}
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" onClick={() => (setMode(null), setError(null))}>
            Annuleren
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={pending}
            onClick={() => run(() => deleteFolder(current.id), "Map verwijderd", () => router.push(parentHref))}
          >
            Verwijderen
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => setMode("new")}
        className="text-primary flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-[#8FB8AF] text-[15px] font-semibold"
      >
        <FolderPlus className="size-[18px]" aria-hidden="true" />
        {current ? "Submap maken" : "Nieuwe map"}
      </button>
      {current && !current.is_system ? (
        <>
          <Button type="button" variant="outline" size="icon" aria-label="Map hernoemen" onClick={() => setMode("rename")}>
            <Pencil />
          </Button>
          {canDelete ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Map verwijderen"
              className="text-destructive"
              onClick={() => setMode("delete")}
            >
              <Trash2 />
            </Button>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
