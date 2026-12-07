"use client";

import { Loader2, Mail } from "lucide-react";
import { useActionState, useState } from "react";

import { FormError } from "@/components/form-error";
import { PasswordInput } from "@/components/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  requestPasswordReset,
  sendLoginCode,
  signInWithPassword,
  signUp,
  verifyLoginCode,
  type AuthState,
} from "./actions";

type Mode = "login" | "register" | "forgot" | "code";
type Props = { next: string; linkError: boolean };

export function LoginForm({ next, linkError }: Props) {
  const [mode, setMode] = useState<Mode>("login");
  // Nieuwe key per moduswissel: elk formulier start met een schone staat.
  const [key, setKey] = useState(0);
  const go = (m: Mode) => {
    setMode(m);
    setKey((k) => k + 1);
  };

  return (
    <div className="flex flex-col gap-4">
      {(mode === "login" || mode === "register") && (
        <div role="tablist" className="bg-muted grid grid-cols-2 rounded-xl p-1">
          {(["login", "register"] as const).map((m) => (
            <button
              key={m}
              role="tab"
              type="button"
              aria-selected={mode === m}
              onClick={() => go(m)}
              className={cn(
                "h-10 rounded-lg text-[15px] font-semibold transition-colors",
                mode === m ? "bg-card shadow-sm" : "text-muted-foreground",
              )}
            >
              {m === "login" ? "Inloggen" : "Account maken"}
            </button>
          ))}
        </div>
      )}
      {mode === "login" && <PasswordLogin key={key} next={next} linkError={linkError && key === 0} go={go} />}
      {mode === "register" && <Register key={key} />}
      {mode === "forgot" && <Forgot key={key} go={go} />}
      {mode === "code" && <CodeLogin key={key} next={next} go={go} />}
    </div>
  );
}

function Sent({ text, onBack }: { text: string; onBack: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="bg-secondary text-secondary-foreground flex gap-3 rounded-2xl p-4 text-sm">
        <Mail className="mt-0.5 size-5 flex-none" />
        <div>
          <p className="font-semibold">Check je mailbox</p>
          <p className="mt-1">{text}</p>
        </div>
      </div>
      <Button variant="outline" type="button" onClick={onBack}>
        Terug naar inloggen
      </Button>
    </div>
  );
}

function PasswordLogin({ next, linkError, go }: { next: string; linkError: boolean; go: (m: Mode) => void }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(signInWithPassword, {
    error: linkError ? "Deze link is ongeldig of verlopen. Vraag een nieuwe aan." : undefined,
  });
  return (
    <>
      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="next" value={next} />
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">E-mailadres</Label>
          <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={state.values?.email} placeholder="naam@voorbeeld.be" />
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between">
            <Label htmlFor="password">Wachtwoord</Label>
            <button type="button" onClick={() => go("forgot")} className="text-primary text-sm font-semibold">
              Wachtwoord vergeten?
            </button>
          </div>
          <PasswordInput id="password" name="password" autoComplete="current-password" required aria-invalid={!!state.error} />
        </div>
        <FormError message={state.error} />
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Inloggen
        </Button>
      </form>
      <div className="text-muted-foreground flex items-center gap-3 text-xs">
        <span className="bg-border h-px flex-1" />
        of
        <span className="bg-border h-px flex-1" />
      </div>
      <Button variant="outline" type="button" onClick={() => go("code")}>
        Inloggen met een code per e-mail
      </Button>
    </>
  );
}

function Register() {
  const [state, action, pending] = useActionState<AuthState, FormData>(signUp, {});
  const [done, setDone] = useState(false);
  if (state.sent && !done) return <Sent text={state.sent} onBack={() => setDone(true)} />;
  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="name">Je naam</Label>
        <Input id="name" name="name" autoComplete="name" required maxLength={80} defaultValue={state.values?.name} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">E-mailadres</Label>
        <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={state.values?.email} placeholder="naam@voorbeeld.be" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Wachtwoord</Label>
        <PasswordInput id="password" name="password" autoComplete="new-password" required minLength={8} />
        <span className="text-muted-foreground text-xs">Minstens 8 tekens.</span>
      </div>
      <FormError message={state.error} />
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Account aanmaken
      </Button>
    </form>
  );
}

function Forgot({ go }: { go: (m: Mode) => void }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(requestPasswordReset, {});
  if (state.sent) return <Sent text={state.sent} onBack={() => go("login")} />;
  return (
    <form action={action} className="flex flex-col gap-4">
      <div>
        <h2 className="text-xl font-semibold">Wachtwoord vergeten</h2>
        <p className="text-muted-foreground mt-1 text-sm">We sturen je een link om een nieuw wachtwoord in te stellen.</p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">E-mailadres</Label>
        <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={state.values?.email} />
      </div>
      <FormError message={state.error} />
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Stuur herstellink
      </Button>
      <Button variant="ghost" type="button" onClick={() => go("login")}>
        Terug naar inloggen
      </Button>
    </form>
  );
}

function CodeLogin({ next, go }: { next: string; go: (m: Mode) => void }) {
  const [sendState, sendAction, sending] = useActionState<AuthState, FormData>(sendLoginCode, {});
  const [codeState, codeAction, verifying] = useActionState<AuthState, FormData>(verifyLoginCode, {});
  const email = sendState.codeFor;

  if (!email) {
    return (
      <form action={sendAction} className="flex flex-col gap-4">
        <input type="hidden" name="next" value={next} />
        <div>
          <h2 className="text-xl font-semibold">Inloggen met code</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            We mailen je een link en een code. Handig als je je wachtwoord niet bij de hand hebt.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">E-mailadres</Label>
          <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={sendState.values?.email} />
        </div>
        <FormError message={sendState.error} />
        <Button type="submit" disabled={sending}>
          {sending ? <Loader2 className="animate-spin" /> : <Mail />}
          Stuur mij een code
        </Button>
        <Button variant="ghost" type="button" onClick={() => go("login")}>
          Terug naar inloggen met wachtwoord
        </Button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-secondary text-secondary-foreground flex gap-3 rounded-2xl p-4 text-sm">
        <Mail className="mt-0.5 size-5 flex-none" />
        <p>
          Als er een account bestaat voor <b>{email}</b>, kreeg je een mail. Tik op de link of vul de code in.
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
            className="text-center font-display text-2xl tracking-[0.4em]"
            aria-invalid={!!codeState.error}
          />
        </div>
        <FormError message={codeState.error} />
        <Button type="submit" disabled={verifying}>
          {verifying && <Loader2 className="animate-spin" />}
          Inloggen
        </Button>
      </form>
      <Button variant="ghost" type="button" onClick={() => go("login")}>
        Terug naar inloggen met wachtwoord
      </Button>
    </div>
  );
}
