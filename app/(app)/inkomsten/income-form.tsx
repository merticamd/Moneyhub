"use client";

import { Trash2 } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { FormError } from "@/components/form-error";
import { SwitchRow } from "@/components/switch-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { deleteIncome, saveIncome, saveStartBalance, type IncomeFormState, type StartBalanceState } from "./actions";

export type IncomeValues = { id?: string; description: string; amount: string; received_on: string; recurring?: boolean };

export function IncomeForm({ initial, writable }: { initial: IncomeValues; writable: boolean }) {
  const [state, action, pending] = useActionState<IncomeFormState, FormData>(saveIncome, {});
  const [confirmDelete, setConfirmDelete] = useState(false);
  // vinkje terug uit na elke bewaarde invoer (nieuwe `state`)
  const [rec, setRec] = useState<{ for: IncomeFormState; on: boolean }>({ for: state, on: false });
  const recurring = rec.for === state ? rec.on : !state.ok && state.values?.recurring === "on";
  const setRecurring = (on: boolean) => setRec({ for: state, on });
  const v = { ...initial, ...state.values };
  const e = state.errors ?? {};
  const first = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.ok) {
      toast.success("Inkomen toegevoegd");
      first.current?.focus();
    }
  }, [state]);

  return (
    <div className="flex flex-col gap-3">
      <form action={action} className="flex flex-col gap-3" key={JSON.stringify(state)}>
        {initial.id ? <input type="hidden" name="id" value={initial.id} /> : null}
        <fieldset disabled={!writable || pending} className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="description">Omschrijving</Label>
            <Input
              ref={first}
              id="description"
              name="description"
              defaultValue={v.description}
              placeholder="bv. Loon An"
              maxLength={120}
              required
              aria-invalid={!!e.description}
            />
            {e.description ? <p className="text-destructive text-[13px]">{e.description}</p> : null}
          </div>
          <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="amount">Bedrag (€)</Label>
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
              {e.amount ? <p className="text-destructive text-[13px]">{e.amount}</p> : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="received_on">Datum</Label>
              <Input id="received_on" name="received_on" type="date" defaultValue={v.received_on} required />
              {e.received_on ? <p className="text-destructive text-[13px]">{e.received_on}</p> : null}
            </div>
          </div>
          {initial.id ? (
            initial.recurring ? (
              <p className="text-muted-foreground text-[13px]">
                Vast inkomen: deze wijziging geldt alleen voor deze maand. Het sjabloon beheer je bij Vaste kosten.
              </p>
            ) : null
          ) : (
            <SwitchRow
              name="recurring"
              title="Elke maand terugkerend"
              description="Bv. je loon: staat dan elke maand automatisch klaar"
              checked={recurring}
              onChange={setRecurring}
            />
          )}
          <FormError message={state.error} />
          {writable ? (
            <Button type="submit" disabled={pending}>
              {pending ? "Bezig…" : initial.id ? "Wijzigingen opslaan" : "Inkomen toevoegen"}
            </Button>
          ) : null}
        </fieldset>
      </form>

      {initial.id && writable ? (
        confirmDelete ? (
          <form action={deleteIncome} className="bg-danger-soft flex flex-col gap-3 rounded-2xl p-4">
            <input type="hidden" name="id" value={initial.id} />
            <p className="text-danger-soft-foreground text-sm font-medium">Dit inkomen verwijderen?</p>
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
            Inkomen verwijderen
          </Button>
        )
      ) : null}
    </div>
  );
}

export function StartBalanceForm({ period, value, writable }: { period: string; value: string; writable: boolean }) {
  const [state, action, pending] = useActionState<StartBalanceState, FormData>(saveStartBalance, {});
  useEffect(() => {
    if (state.ok) toast.success("Startsaldo opgeslagen");
  }, [state]);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="period" value={period} />
      <Label htmlFor="start_balance">Saldo op je rekening bij het begin van de maand</Label>
      <div className="flex gap-2">
        <Input
          id="start_balance"
          name="start_balance"
          defaultValue={value}
          inputMode="decimal"
          placeholder="Leeg = niet ingevuld"
          disabled={!writable || pending}
          className="tabular-nums"
        />
        {writable ? (
          <Button type="submit" variant="secondary" disabled={pending} className="shrink-0">
            Bewaar
          </Button>
        ) : null}
      </div>
      <FormError message={state.error} />
    </form>
  );
}
