"use client";

import { Loader2 } from "lucide-react";
import { useActionState } from "react";

import { FormError } from "@/components/form-error";
import { PasswordInput } from "@/components/password-input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { setPassword, type SetPasswordState } from "./actions";

export function SetPasswordForm() {
  const [state, action, pending] = useActionState<SetPasswordState, FormData>(setPassword, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <div>
        <h2 className="text-xl font-semibold">Nieuw wachtwoord</h2>
        <p className="text-muted-foreground mt-1 text-sm">Kies een wachtwoord van minstens 8 tekens.</p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Nieuw wachtwoord</Label>
        <PasswordInput id="password" name="password" autoComplete="new-password" required minLength={8} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="confirm">Herhaal wachtwoord</Label>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required minLength={8} />
      </div>
      <FormError message={state.error} />
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Wachtwoord opslaan
      </Button>
    </form>
  );
}
