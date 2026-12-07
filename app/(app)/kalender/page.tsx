import { CalendarDays } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Kalender" };

export default function CalendarPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="pt-2 text-2xl font-semibold">Kalender</h1>
      <section className="bg-card text-muted-foreground flex flex-col items-center gap-3 rounded-2xl border p-8 text-center text-sm">
        <CalendarDays className="text-primary size-8" aria-hidden="true" />
        De kalender met al je vervaldagen komt in de volgende fase, samen met de vaste kosten.
      </section>
    </div>
  );
}
