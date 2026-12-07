"use client";

import { Pause, Play, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { toast } from "sonner";

import { FormError } from "@/components/form-error";
import { SwitchRow } from "@/components/switch-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FREQUENCY_LABELS } from "@/lib/recurring";
import { CATEGORIES, FREQUENCIES } from "@/lib/types";
import { cn } from "@/lib/utils";
import { deleteTemplate, resumeTemplate, saveTemplate, stopTemplate, type TemplateFormState } from "./actions";

export type TemplateValues = {
  kind: "bill" | "income";
  id: string;
  name: string;
  amount: string;
  frequency: string;
  day_of_month: string;
  end_date: string;
  active: boolean;
  // alleen voor kosten
  category?: string;
  structured_ref?: string;
  iban?: string;
  note?: string;
  via_visa?: boolean;
  amount_is_estimate?: boolean;
};

function Err({ msg }: { msg?: string }) {
  return msg ? <p className="text-destructive text-[13px]">{msg}</p> : null;
}

export function TemplateForm({ initial, writable }: { initial: TemplateValues; writable: boolean }) {
  const [state, action, pending] = useActionState<TemplateFormState, FormData>(saveTemplate, {});
  const v = { ...initial, ...state.values } as TemplateValues & Record<string, string>;
  const e = state.errors ?? {};
  const isBill = initial.kind === "bill";
  const [frequency, setFrequency] = useState(String(v.frequency || "monthly"));
  const [category, setCategory] = useState(String(v.category || "Overig"));
  const [visa, setVisa] = useState(state.values ? state.values.via_visa === "on" : !!initial.via_visa);
  const [estimate, setEstimate] = useState(state.values ? state.values.amount_is_estimate === "on" : !!initial.amount_is_estimate);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, start] = useTransition();
  const router = useRouter();

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, msg: string, after?: () => void) {
    start(async () => {
      const res = await fn();
      if (!res.ok) toast.error(res.error ?? "Dat lukte niet.");
      else {
        toast.success(msg);
        after?.();
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <form action={action} className="flex flex-col gap-4" key={JSON.stringify(state.values ?? {})}>
        <input type="hidden" name="kind" value={initial.kind} />
        <input type="hidden" name="id" value={initial.id} />
        <fieldset disabled={!writable || pending} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="name">{isBill ? "Naam" : "Omschrijving"}</Label>
            <Input id="name" name={isBill ? "name" : "description"} defaultValue={v.name} maxLength={120} required />
            <Err msg={e.name ?? e.description} />
          </div>

          <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="amount">Bedrag (€)</Label>
              <Input id="amount" name="amount" defaultValue={v.amount} inputMode="decimal" required className="tabular-nums" />
              <Err msg={e.amount} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="day_of_month">Dag van de maand</Label>
              <Input id="day_of_month" name="day_of_month" defaultValue={v.day_of_month} inputMode="numeric" required />
              <Err msg={e.day_of_month} />
            </div>
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1.5 text-sm font-semibold">Frequentie</legend>
            <input type="hidden" name="frequency" value={frequency} />
            <div className="grid grid-cols-2 gap-2">
              {FREQUENCIES.map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={frequency === f}
                  onClick={() => setFrequency(f)}
                  className={cn(
                    "h-11 rounded-xl border-[1.5px] text-sm font-medium",
                    frequency === f ? "border-primary bg-secondary text-secondary-foreground" : "border-input bg-card",
                  )}
                >
                  {FREQUENCY_LABELS[f]}
                </button>
              ))}
            </div>
            <Err msg={e.frequency} />
          </fieldset>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="end_date">Einddatum (optioneel)</Label>
            <Input id="end_date" name="end_date" type="date" defaultValue={v.end_date} />
            <p className="text-muted-foreground text-xs">Laatste maand dat deze kost terugkomt, bv. de laatste afbetaling.</p>
            <Err msg={e.end_date} />
          </div>

          {isBill ? (
            <>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1.5 text-sm font-semibold">Categorie</legend>
                <input type="hidden" name="category" value={category} />
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={category === c}
                      onClick={() => setCategory(c)}
                      className={cn(
                        "h-11 rounded-full border-[1.5px] px-3.5 text-sm font-medium",
                        category === c ? "border-primary bg-secondary text-secondary-foreground" : "border-input bg-card",
                      )}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </fieldset>
              <SwitchRow
                name="amount_is_estimate"
                title="Variabel bedrag (schatting)"
                description="Wordt als “geschat” getoond tot je het aanpast"
                checked={estimate}
                onChange={setEstimate}
              />
              <SwitchRow name="via_visa" title="Betaald met Visa" checked={visa} onChange={setVisa} />
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="structured_ref">Mededeling (optioneel)</Label>
                <Input id="structured_ref" name="structured_ref" defaultValue={v.structured_ref} className="font-mono" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="iban">IBAN begunstigde (optioneel)</Label>
                <Input id="iban" name="iban" defaultValue={v.iban} className="font-mono" autoCapitalize="characters" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="note">Notitie (optioneel)</Label>
                <Input id="note" name="note" defaultValue={v.note} maxLength={1000} />
              </div>
            </>
          ) : null}

          <FormError message={state.error} />
          {writable ? (
            <>
              <Button type="submit" size="lg" disabled={pending}>
                {pending ? "Bezig met opslaan…" : "Opslaan"}
              </Button>
              <p className="text-muted-foreground -mt-2 text-center text-xs">
                Geldt voor alle komende maanden die nog open staan. Betaalde maanden blijven ongewijzigd.
              </p>
            </>
          ) : null}
        </fieldset>
      </form>

      {writable ? (
        confirmDelete ? (
          <div className="bg-danger-soft flex flex-col gap-3 rounded-2xl p-4">
            <p className="text-danger-soft-foreground text-sm font-medium">
              Vaste {isBill ? "kost" : "inkomen"} verwijderen? Komende open maanden verdwijnen, betaalde en voorbije blijven staan.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" onClick={() => setConfirmDelete(false)}>
                Annuleren
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                onClick={() => run(() => deleteTemplate(initial.kind, initial.id), "Verwijderd", () => router.push("/vaste-kosten"))}
              >
                Verwijderen
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {initial.active ? (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => run(() => stopTemplate(initial.kind, initial.id), "Stopgezet")}
              >
                <Pause />
                Stopzetten
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => run(() => resumeTemplate(initial.kind, initial.id), "Hervat")}
              >
                <Play />
                Hervatten
              </Button>
            )}
            <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
              <Trash2 />
              Verwijderen
            </Button>
          </div>
        )
      ) : null}

      <Link href="/vaste-kosten" className="text-primary py-2 text-center text-[15px] font-semibold">
        Terug naar vaste kosten
      </Link>
    </div>
  );
}
