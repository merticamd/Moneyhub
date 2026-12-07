"use client";

import { FileText, ImageIcon, Loader2, Paperclip } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { DocumentDelete } from "@/components/document-delete";
import { Button } from "@/components/ui/button";
import { uploadFile } from "@/lib/upload-client";
import { addBillAttachment } from "../documenten/actions";

export type Attachment = { id: string; title: string; file_name: string | null; mime_type: string | null };

/** Bestanden bij een factuur: openen, toevoegen, verwijderen. */
export function BillAttachments({
  billId,
  householdId,
  attachments,
  writable,
}: {
  billId: string;
  householdId: string;
  attachments: Attachment[];
  writable: boolean;
}) {
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  function add(file: File | undefined) {
    if (!file) return;
    setError(null);
    start(async () => {
      try {
        const up = await uploadFile(file, householdId);
        const res = await addBillAttachment(billId, up);
        if (!res.ok) return setError(res.error);
        toast.success("Bestand toegevoegd");
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Opladen mislukt.");
      }
    });
  }

  return (
    <section className="flex flex-col gap-2" aria-labelledby="bijlagen">
      <h2 id="bijlagen" className="text-sm font-semibold">
        Factuur als bestand
      </h2>
      {attachments.length > 0 ? (
        <ul className="bg-card overflow-hidden rounded-2xl border">
          {attachments.map((a, i) => (
            <li key={a.id} className={`flex items-center gap-1 pr-2 ${i > 0 ? "border-t" : ""}`}>
              <a
                href={`/api/documenten/${a.id}`}
                target="_blank"
                rel="noopener"
                className="hover:bg-accent/50 flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3"
              >
                <span className="bg-muted text-muted-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
                  {a.mime_type?.startsWith("image/") ? <ImageIcon className="size-4" aria-hidden /> : <FileText className="size-4" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{a.file_name || a.title}</span>
                  <span className="text-muted-foreground block text-xs">Tik om te openen</span>
                </span>
              </a>
              {writable ? <DocumentDelete id={a.id} title={a.file_name || a.title} /> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {writable ? (
        <>
          <input
            ref={input}
            type="file"
            accept="application/pdf,image/*,.heic,.heif"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              add(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <Button type="button" variant="outline" onClick={() => input.current?.click()} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <Paperclip />}
            {attachments.length > 0 ? "Nog een bestand toevoegen" : "Foto of PDF toevoegen"}
          </Button>
        </>
      ) : attachments.length === 0 ? (
        <p className="text-muted-foreground text-sm">Geen bestand.</p>
      ) : null}
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
    </section>
  );
}
