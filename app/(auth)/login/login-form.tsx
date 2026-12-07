"use client";

import { Loader2, Mail } from "lucide-react";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { sendLoginEmail, verifyLoginCode, type LoginState } from "./actions";

type Props = { next: string; linkError: boolean };

/** Bij "Ander e-mailadres" wordt de flow opnieuw opgebouwd (nieuwe key). */
export function LoginForm(props: Props) {
  const [attempt, setAttempt] = useState(0);
  return (
    <LoginFlow
      key={attempt}
      {...props}
      linkError={props.linkError && attempt === 0}
      onRestart={() => setAttempt((n) => n + 1)}
    />
  );
}

function LoginFlow({ next, linkError, onRestart }: Props & { onRestart: () => void }) {
  const [emailState, emailAction, emailPending] = useActionState<LoginState, FormData>(sendLoginEmail, {
    step: "email",
    error: linkError ? "Deze link is ongeldig of verlopen. Vraag een nieuwe aan." : undefined,
  });
  const [codeState, codeAction, codePending] = useActionState<LoginState, FormData>(verifyLoginCode, {
    step: "email",
  });
  if (emailState.step !== "code") {
    return (
      <form action={emailAction} className="flex flex-col gap-4">
        <input type="hidden" name="next" value={next} />
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">E-mailadres</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            defaultValue={emailState.email}
            placeholder="naam@voorbeeld.be"
            aria-invalid={!!emailState.error}
          />
        </div>
        {emailState.error && (
          <p role="alert" className="text-destructive text-sm">
            {emailState.error}
          </p>
        )}
        <Button type="submit" disabled={emailPending}>
          {emailPending ? <Loader2 className="animate-spin" /> : <Mail />}
          Stuur mij een inloglink
        </Button>
        <p className="text-muted-foreground text-xs">
          Nog geen account? Vul gewoon je e-mailadres in, dan wordt er een aangemaakt.
        </p>
      </form>
    );
  }

  const email = emailState.email;
  const codeError = codeState.step === "code" ? codeState.error : undefined;

  return (
    <div className="flex flex-col gap-5">
      <div className="bg-muted rounded-lg p-4 text-sm">
        <p className="font-medium">Check je mailbox</p>
        <p className="text-muted-foreground mt-1">
          We stuurden een inloglink naar <span className="text-foreground font-medium">{email}</span>. Tik op de
          link, of vul hieronder de code uit de e-mail in.
        </p>
      </div>
      <form action={codeAction} className="flex flex-col gap-4">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next} />
        <div className="flex flex-col gap-2">
          <Label htmlFor="code">Code uit de e-mail</Label>
          <Input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]*"
            maxLength={12}
            required
            className="text-center text-2xl tracking-[0.4em]"
            aria-invalid={!!codeError}
          />
        </div>
        {codeError && (
          <p role="alert" className="text-destructive text-sm">
            {codeError}
          </p>
        )}
        <Button type="submit" disabled={codePending}>
          {codePending && <Loader2 className="animate-spin" />}
          Inloggen
        </Button>
      </form>
      <Button variant="ghost" type="button" onClick={onRestart}>
        Ander e-mailadres gebruiken
      </Button>
    </div>
  );
}
