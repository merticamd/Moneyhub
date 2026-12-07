"use client";

import { FileUp, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { uploadFile } from "@/lib/upload-client";
import { createDocument } from "@/app/(app)/documenten/actions";

const titleFromName = (name: string) => name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 200);

/** Document opladen in een map van het archief. */
export function DocumentUpload({ householdId, folderId, folderName }: { householdId: string; folderId: string | null; folderName?: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();

  function save(fd: FormData) {
    if (!file) return;
    setError(null);
    start(async () => {
      try {
        const up = await uploadFile(file, householdId);
        const res = await createDocument({
          ...up,
          folderId,
          title: String(fd.get("title") ?? ""),
          documentDate: String(fd.get("document_date") ?? ""),
          validUntil: String(fd.get("valid_until") ?? ""),
        });
        if (!res.ok) {
          setError(res.error);
          return;
        }
        toast.success("Document bewaard");
        setFile(null);
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Opladen mislukt.");
      }
    });
  }

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="application/pdf,image/*,.heic,.heif"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          setFile(e.target.files?.[0] ?? null);
          setError(null);
          e.target.value = "";
        }}
      />
      {file ? (
        <form action={save} className="bg-card flex flex-col gap-3 rounded-2xl border p-4">
          <p className="text-sm font-semibold">
            Document opladen{folderName ? ` in ${folderName}` : ""}
            <span className="text-muted-foreground block truncate text-xs font-normal">{file.name}</span>
          </p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="doc-title">Titel</Label>
            <Input id="doc-title" name="title" defaultValue={titleFromName(file.name)} maxLength={200} required disabled={pending} />
          </div>
          <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="doc-date">Datum</Label>
              <Input id="doc-date" name="document_date" type="date" disabled={pending} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="doc-valid">Geldig tot</Label>
              <Input id="doc-valid" name="valid_until" type="date" disabled={pending} />
            </div>
          </div>
          <p className="text-muted-foreground -mt-1 text-xs">Beide datums zijn niet verplicht.</p>
          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={() => setFile(null)} disabled={pending}>
              Annuleren
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : null}
              Bewaren
            </Button>
          </div>
        </form>
      ) : (
        <Button type="button" className="h-12" onClick={() => input.current?.click()}>
          <FileUp />
          Document opladen
        </Button>
      )}
      {!file && error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
    </>
  );
}
