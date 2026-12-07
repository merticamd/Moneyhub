"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { deleteDocument } from "@/app/(app)/documenten/actions";

/** Prullenbak-knop met bevestiging. */
export function DocumentDelete({ id, title }: { id: string; title: string }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();

  if (!confirm) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="text-destructive shrink-0"
        aria-label={`${title} verwijderen`}
        onClick={() => setConfirm(true)}
      >
        <Trash2 />
      </Button>
    );
  }
  return (
    <span className="flex shrink-0 items-center gap-1">
      <Button type="button" variant="outline" size="sm" onClick={() => setConfirm(false)} disabled={pending}>
        Nee
      </Button>
      <Button
        type="button"
        variant="destructive"
        size="sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await deleteDocument(id);
            if (!res.ok) toast.error(res.error);
            else {
              toast.success("Verwijderd");
              router.refresh();
            }
          })
        }
      >
        Verwijder
      </Button>
    </span>
  );
}
