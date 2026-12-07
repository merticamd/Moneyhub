"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";

import { CopyButton } from "@/components/copy-button";
import { SwitchRow } from "@/components/switch-row";
import { FormError } from "@/components/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isValidIban, isValidStructuredRef } from "@/lib/belgian";
import { FREQUENCY_LABELS } from "@/lib/recurring";
import { CATEGORIES, FREQUENCIES } from "@/lib/types";
import { cn } from "@/lib/utils";
import { deleteBill, saveBill, type BillFormState } from "./actions";

export type BillFormValues = {
  id?: string;
  name: string;
  amount: string;
  due_date: string;
  invoice_date: string;
  category: string;
  structured_ref: string;
  iban: string;
  note: string;
  via_visa: boolean;
  /** gekoppeld sjabloon (vaste kost), met korte omschrijving */
  recurring?: { id: string; label: string } | null;
};

function refWarning(v: string) {
  if (!v.trim() || v.replace(/\D/g, "").length < 10) return undefined;
  return isValidStructuredRef(v) ? undefined : "Deze gestructureerde mededeling klopt niet (controlegetal).";
}
function ibanWarning(v: string) {
  if (!v.trim()) return undefined;
  return isValidIban(v) ? undefined : "Dit IBAN lijkt niet te kloppen. Controleer het even.";
}

function Field({
  id,
  label,
  error,
  warning,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  warning?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-destructive text-[13px]">
          {error}
        </p>
      ) : warning ? (
        <p className="text-warning-soft-foreground bg-warning-soft rounded-lg px-2.5 py-1.5 text-[13px]">{warning}</p>
      ) : hint ? (
        <p className="text-muted-foreground text-xs">{hint}</p>
      ) : null}
    </div>
  );
}

export function BillForm({
  initial,
  writable,
  startRecurring = false,
}: {
  initial: BillFormValues;
  writable: boolean;
  startRecurring?: boolean;
}) {
  const [state, action, pending] = useActionState<BillFormState, FormData>(saveBill, {});
  const v = { frequency: "", day_of_month: "", end_date: "", scope: "", ...initial, ...state.values };
  const e = state.errors ?? {};
  const [category, setCategory] = useState(v.category || "Overig");
  const [ref, setRef] = useState(v.structured_ref);
  const [iban, setIban] = useState(v.iban);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [visa, setVisa] = useState(state.values ? state.values.via_visa === "on" : initial.via_visa);
  const [recurring, setRecurring] = useState(state.values ? state.values.recurring === "on" : startRecurring);
  const [frequency, setFrequency] = useState(v.frequency || "monthly");
  const [estimate, setEstimate] = useState(state.values?.amount_is_estimate === "on");
  const [scope, setScope] = useState(v.scope || "this");
  const key = JSON.stringify(state.values ?? {});

  return (
    <div className="flex flex-col gap-4">
      <form action={action} className="flex flex-col gap-4" key={key}>
        {initial.id ? <input type="hidden" name="id" value={initial.id} /> : null}
        <fieldset disabled={!writable || pending} className="flex flex-col gap-4">
          <Field id="name" label="Naam" error={e.name}>
            <Input
              id="name"
              name="name"
              defaultValue={v.name}
              placeholder="bv. Elektriciteit & gas"
              autoComplete="off"
              maxLength={120}
              required
              aria-invalid={!!e.name}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
            <Field id="amount" label="Bedrag (€)" error={e.amount}>
              <Input
                id="amount"
                name="amount"
                defaultValue={v.amount}
                inputMode="decimal"
                placeholder="0,00"
                required
                aria-invalid={!!e.amount}
                className="tabular-nums"
              />
            </Field>
            <Field id="due_date" label="Vervaldatum" error={e.due_date}>
              <Input id="due_date" name="due_date" type="date" defaultValue={v.due_date} required aria-invalid={!!e.due_date} />
            </Field>
          </div>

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
                    category === c
                      ? "border-primary bg-secondary text-secondary-foreground"
                      : "border-input bg-card text-foreground",
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
            {e.category ? <p className="text-destructive text-[13px]">{e.category}</p> : null}
          </fieldset>

          <Field id="structured_ref" label="Mededeling" warning={refWarning(ref)} hint="Gestructureerd (+++123/4567/89012+++) of vrij">
            <div className="flex items-center gap-1">
              <Input
                id="structured_ref"
                name="structured_ref"
                value={ref}
                onChange={(ev) => setRef(ev.target.value)}
                placeholder="+++000/0000/00000+++"
                autoComplete="off"
                className="font-mono"
              />
              {ref.trim() ? <CopyButton value={ref} label="Mededeling" /> : null}
            </div>
          </Field>

          <Field id="iban" label="IBAN begunstigde" warning={ibanWarning(iban)}>
            <div className="flex items-center gap-1">
              <Input
                id="iban"
                name="iban"
                value={iban}
                onChange={(ev) => setIban(ev.target.value)}
                placeholder="BE00 0000 0000 0000"
                autoComplete="off"
                autoCapitalize="characters"
                className="font-mono"
              />
              {iban.trim() ? <CopyButton value={iban} label="IBAN" /> : null}
            </div>
          </Field>

          <SwitchRow
            name="via_visa"
            title="Betaald met Visa"
            description="Komt in het Visa-overzicht met totaal"
            checked={visa}
            onChange={setVisa}
          />

          {initial.recurring ? (
            <fieldset className="bg-secondary/60 flex flex-col gap-2 rounded-2xl p-3.5">
              <legend className="sr-only">Wijziging toepassen op</legend>
              <p className="text-secondary-foreground text-sm">
                <b>Vaste kost</b> · {initial.recurring.label}.{" "}
                <Link href={`/vaste-kosten/${initial.recurring.id}`} className="font-semibold underline underline-offset-2">
                  Sjabloon bekijken
                </Link>
              </p>
              <input type="hidden" name="scope" value={scope} />
              {[
                { key: "this", title: "Alleen deze maand", sub: "Andere maanden blijven zoals ze zijn" },
                { key: "following", title: "Deze en alle volgende maanden", sub: "Betaalde maanden blijven ongewijzigd" },
              ].map((o) => (
                <button
                  key={o.key}
                  type="button"
                  aria-pressed={scope === o.key}
                  onClick={() => setScope(o.key)}
                  className={cn(
                    "min-h-14 rounded-xl border-[1.5px] px-3.5 py-2 text-left",
                    scope === o.key ? "border-primary bg-card" : "border-input bg-card/60",
                  )}
                >
                  <span className="block text-[15px] font-semibold">{o.title}</span>
                  <span className="text-muted-foreground block text-[13px]">{o.sub}</span>
                </button>
              ))}
            </fieldset>
          ) : (
            <>
              <SwitchRow
                name="recurring"
                title="Terugkerende kost"
                description="Staat elke periode automatisch in je overzicht en kalender"
                checked={recurring}
                onChange={setRecurring}
              />
              {recurring ? (
                <div className="flex flex-col gap-4 rounded-2xl border border-dashed p-3.5">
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
                    {e.frequency ? <p className="text-destructive text-[13px]">{e.frequency}</p> : null}
                  </fieldset>
                  <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
                    <Field id="day_of_month" label="Dag van de maand" error={e.day_of_month} hint="Leeg = dag van de vervaldatum">
                      <Input id="day_of_month" name="day_of_month" inputMode="numeric" defaultValue={v.day_of_month} placeholder="bv. 13" />
                    </Field>
                    <Field id="end_date" label="Einddatum" error={e.end_date} hint="Optioneel, bv. laatste afbetaling">
                      <Input id="end_date" name="end_date" type="date" defaultValue={v.end_date} />
                    </Field>
                  </div>
                  <fieldset>
                    <legend className="mb-1.5 text-sm font-semibold">Bedrag</legend>
                    {estimate ? <input type="hidden" name="amount_is_estimate" value="on" /> : null}
                    <div className="bg-muted grid grid-cols-2 rounded-xl p-1">
                      {[
                        { on: false, label: "Vast" },
                        { on: true, label: "Variabel (schatting)" },
                      ].map((o) => (
                        <button
                          key={o.label}
                          type="button"
                          aria-pressed={estimate === o.on}
                          onClick={() => setEstimate(o.on)}
                          className={cn(
                            "h-10 rounded-[9px] text-sm font-semibold",
                            estimate === o.on ? "bg-card text-foreground shadow-xs" : "text-muted-foreground",
                          )}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                    {estimate ? (
                      <p className="text-muted-foreground mt-1.5 text-xs">Het bedrag wordt als “geschat” getoond tot je het aanpast.</p>
                    ) : null}
                  </fieldset>
                </div>
              ) : null}
            </>
          )}

          <Field id="invoice_date" label="Factuurdatum (optioneel)" error={e.invoice_date}>
            <Input id="invoice_date" name="invoice_date" type="date" defaultValue={v.invoice_date} />
          </Field>

          <Field id="note" label="Notitie (optioneel)" error={e.note}>
            <textarea
              id="note"
              name="note"
              defaultValue={v.note}
              rows={3}
              maxLength={1000}
              className="border-input bg-card focus-visible:border-ring focus-visible:ring-ring/50 rounded-xl border-[1.5px] px-3.5 py-3 text-base outline-none focus-visible:ring-[3px]"
            />
          </Field>

          <FormError message={state.error} />

          {writable ? (
            <Button type="submit" size="lg" disabled={pending}>
              {pending ? "Bezig met opslaan…" : initial.id ? "Wijzigingen opslaan" : "Factuur opslaan"}
            </Button>
          ) : (
            <p className="text-muted-foreground text-sm">Je hebt alleen leesrechten in dit huishouden.</p>
          )}
        </fieldset>
      </form>

      {initial.id && writable ? (
        confirmDelete ? (
          <form action={deleteBill} className="bg-danger-soft flex flex-col gap-3 rounded-2xl p-4">
            <input type="hidden" name="id" value={initial.id} />
            <p className="text-danger-soft-foreground text-sm font-medium">Deze factuur definitief verwijderen?</p>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" onClick={() => setConfirmDelete(false)}>
                Annuleren
              </Button>
              <Button type="submit" variant="destructive">
                Verwijderen
              </Button>
            </div>
          </form>
        ) : (
          <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>
            <Trash2 />
            Factuur verwijderen
          </Button>
        )
      ) : null}

      <Link href="/" className="text-primary py-2 text-center text-[15px] font-semibold">
        Annuleren
      </Link>
    </div>
  );
}
