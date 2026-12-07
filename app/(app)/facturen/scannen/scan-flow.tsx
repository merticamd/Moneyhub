"use client";

import { Camera, FileUp, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import type { BillDraft } from "@/lib/scan-draft";
import { uploadFile, type Uploaded } from "@/lib/upload-client";
import { discardUpload, scanUpload } from "../../documenten/actions";
import { BillForm } from "../bill-form";

type State =
  | { step: "pick"; error?: string }
  | { step: "busy"; label: string; preview: string | null }
  | { step: "form"; file: Uploaded; draft: BillDraft | null; notice?: string; preview: string | null };

/** Foto nemen of bestand kiezen → opladen → laten lezen → formulier nakijken. */
export function ScanFlow({
  householdId,
  categories,
  today,
  writable,
  scanEnabled,
}: {
  householdId: string;
  categories: string[];
  today: string;
  writable: boolean;
  scanEnabled: boolean;
}) {
  const [state, setState] = useState<State>({ step: "pick" });
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const preview = state.step === "pick" ? null : state.preview;

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  async function handle(file: File | undefined) {
    if (!file) return;
    const url = file.type.startsWith("image/") && !/hei[cf]/i.test(file.type) ? URL.createObjectURL(file) : null;
    setState({ step: "busy", label: "Bestand opladen…", preview: url });
    let uploaded: Uploaded;
    try {
      uploaded = await uploadFile(file, householdId);
    } catch (e) {
      setState({ step: "pick", error: e instanceof Error ? e.message : "Opladen mislukt." });
      return;
    }
    setState({ step: "busy", label: scanEnabled ? "Factuur lezen… (even geduld)" : "Bijna klaar…", preview: url });
    const res = await scanUpload(uploaded).catch(() => null);
    if (!res || !res.ok) {
      setState({
        step: "form",
        file: uploaded,
        draft: null,
        notice: res && !res.ok ? res.error : "Het automatisch lezen lukte niet. Vul de gegevens zelf in.",
        preview: url,
      });
      return;
    }
    setState({ step: "form", file: uploaded, draft: res.draft, notice: res.notice, preview: url });
  }

  function restart() {
    if (state.step === "form") void discardUpload(state.file.path);
    setState({ step: "pick" });
  }

  if (state.step === "pick") {
    return (
      <div className="flex flex-col gap-3">
        <div className="bg-card flex flex-col items-center gap-2 rounded-2xl border p-6 text-center">
          <span className="bg-secondary text-secondary-foreground flex size-12 items-center justify-center rounded-2xl">
            <Sparkles className="size-6" aria-hidden />
          </span>
          <p className="text-[15px] font-semibold">Neem een foto of kies een PDF</p>
          <p className="text-muted-foreground text-sm">
            {scanEnabled
              ? "De app leest de naam, het bedrag, de vervaldatum, de mededeling en het rekeningnummer. Jij kijkt alles na en bewaart."
              : "Het bestand wordt bij de factuur bewaard. Automatisch invullen komt er zodra het aanstaat."}
          </p>
        </div>
        <input
          ref={camera}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => handle(e.target.files?.[0])}
        />
        <input
          ref={picker}
          type="file"
          accept="application/pdf,image/*,.heic,.heif"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => handle(e.target.files?.[0])}
        />
        <Button type="button" size="lg" className="h-14 text-base" onClick={() => camera.current?.click()} disabled={!writable}>
          <Camera />
          Foto nemen
        </Button>
        <Button type="button" size="lg" variant="outline" className="h-14 text-base" onClick={() => picker.current?.click()} disabled={!writable}>
          <FileUp />
          Bestand of foto kiezen
        </Button>
        {state.error ? (
          <p role="alert" className="text-destructive text-sm">
            {state.error}
          </p>
        ) : null}
      </div>
    );
  }

  if (state.step === "busy") {
    return (
      <div className="bg-card flex flex-col items-center gap-4 rounded-2xl border p-6" aria-live="polite">
        {state.preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={state.preview} alt="" className="max-h-56 rounded-xl object-contain opacity-70" />
        ) : null}
        <p className="flex items-center gap-2 text-[15px] font-medium">
          <Loader2 className="size-5 animate-spin" aria-hidden />
          {state.label}
        </p>
      </div>
    );
  }

  const d = state.draft;
  return (
    <div className="flex flex-col gap-4">
      <div className="bg-card flex items-center gap-3 rounded-2xl border p-3">
        {state.preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={state.preview} alt="Je foto" className="size-16 shrink-0 rounded-lg object-cover" />
        ) : (
          <span className="bg-muted text-muted-foreground flex size-16 shrink-0 items-center justify-center rounded-lg text-xs font-semibold">
            {state.file.mime === "application/pdf" ? "PDF" : "FOTO"}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{state.file.name || "Bestand"}</p>
          <p className="text-muted-foreground text-xs">Wordt bij de factuur bewaard</p>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={restart}>
          <RotateCcw />
          Opnieuw
        </Button>
      </div>
      {state.notice ? (
        <p className="bg-warning-soft text-warning-soft-foreground rounded-xl px-3 py-2 text-sm">{state.notice}</p>
      ) : d ? (
        <p className="bg-success-soft text-success-soft-foreground rounded-xl px-3 py-2 text-sm">
          Ingevuld vanuit je factuur. Kijk alles even na en tik op Opslaan.
        </p>
      ) : null}
      <BillForm
        writable={writable}
        categories={categories}
        attachment={state.file}
        initial={{
          name: d?.name ?? "",
          amount: d?.amount ?? "",
          due_date: d?.due_date ?? today,
          invoice_date: d?.invoice_date ?? "",
          category: d?.category ?? "Overig",
          structured_ref: d?.structured_ref ?? "",
          iban: d?.iban ?? "",
          note: d?.note ?? "",
          via_visa: false,
        }}
      />
    </div>
  );
}
