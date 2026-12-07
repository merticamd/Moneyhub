"use client";

import { CalendarPlus, RefreshCw } from "lucide-react";
import { useState, useSyncExternalStore, useTransition } from "react";
import { toast } from "sonner";

import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { renewCalendarFeed, revokeCalendarFeed } from "./actions";

const subscribe = () => () => {};

export function CalendarFeed({ initialToken }: { initialToken: string | null }) {
  const [token, setToken] = useState(initialToken);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const origin = useSyncExternalStore(subscribe, () => window.location.origin, () => "");
  const url = token && origin ? `${origin}/api/ical/${token}.ics` : "";

  function renew() {
    start(async () => {
      const res = await renewCalendarFeed();
      if (!res.ok) return void toast.error(res.error);
      setToken(res.token);
      setConfirm(false);
      toast.success(token ? "Nieuwe link gemaakt, de oude werkt niet meer" : "Agenda-link gemaakt");
    });
  }

  function revoke() {
    start(async () => {
      const res = await revokeCalendarFeed();
      if (!res.ok) return void toast.error(res.error ?? "Dat lukte niet.");
      setToken(null);
      setConfirm(false);
      toast.success("Agenda-link uitgeschakeld");
    });
  }

  if (!token) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-muted-foreground text-sm">
          Zet al je open facturen, ook de toekomstige vaste kosten, in Google Agenda of de agenda van je gsm. Je krijgt de dag
          ervoor om 9 uur een herinnering.
        </p>
        <Button type="button" onClick={renew} disabled={pending}>
          <CalendarPlus />
          Agenda-link maken
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="bg-muted flex items-center gap-1 rounded-xl py-1 pr-1 pl-3">
        <code className="min-w-0 flex-1 truncate text-xs">{url || "…"}</code>
        {url ? <CopyButton value={url} label="Agenda-link" /> : null}
      </div>
      {url ? (
        <Button asChild variant="secondary">
          <a href={url.replace(/^https?:/, "webcal:")}>
            <CalendarPlus />
            Toevoegen aan agenda
          </a>
        </Button>
      ) : null}
      <p className="text-muted-foreground text-[13px] leading-relaxed">
        <b>Google Agenda</b> (op de computer): Instellingen → Agenda toevoegen → Via URL → plak de link.{" "}
        <b>iPhone</b>: tik op “Toevoegen aan agenda”. Deel deze link met niemand: wie hem heeft, ziet je facturen.
      </p>
      {confirm ? (
        <div className="bg-warning-soft flex flex-col gap-2 rounded-2xl p-3">
          <p className="text-warning-soft-foreground text-sm">
            De huidige link stopt meteen met werken. Je moet de nieuwe opnieuw toevoegen in je agenda.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={() => setConfirm(false)}>
              Annuleren
            </Button>
            <Button type="button" onClick={renew} disabled={pending}>
              Nieuwe link
            </Button>
          </div>
          <Button type="button" variant="ghost" className="text-destructive" onClick={revoke} disabled={pending}>
            Link helemaal uitschakelen
          </Button>
        </div>
      ) : (
        <Button type="button" variant="ghost" onClick={() => setConfirm(true)}>
          <RefreshCw />
          Nieuwe link maken
        </Button>
      )}
    </div>
  );
}
