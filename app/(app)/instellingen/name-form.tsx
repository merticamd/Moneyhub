"use client";

import { Loader2 } from "lucide-react";
import { useActionState, useEffect } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FormState } from "./actions";

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  name: string;
  label: string;
  defaultValue: string;
  disabled?: boolean;
};

/** Eén tekstveld met bewaarknop, gebruikt voor je naam en de naam van het huishouden. */
export function NameForm({ action, name, label, defaultValue, disabled }: Props) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});

  useEffect(() => {
    if (state.ok) toast.success("Bewaard");
  }, [state]);

  return (
    <form action={formAction} className="flex flex-col gap-2">
      <Label htmlFor={name}>{label}</Label>
      <div className="flex gap-2">
        <Input
          id={name}
          name={name}
          defaultValue={defaultValue}
          maxLength={80}
          required
          disabled={disabled}
          aria-invalid={!!state.error}
        />
        {!disabled && (
          <Button type="submit" variant="secondary" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            Bewaar
          </Button>
        )}
      </div>
      {state.error && (
        <p role="alert" className="text-destructive text-sm">
          {state.error}
        </p>
      )}
    </form>
  );
}
