import { Repeat } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Vaste kosten" };

export default function RecurringPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="pt-2 text-2xl font-semibold">Vaste kosten</h1>
      <section className="bg-card text-muted-foreground flex flex-col items-center gap-3 rounded-2xl border p-8 text-center text-sm">
        <Repeat className="text-primary size-8" aria-hidden="true" />
        Hier beheer je straks je terugkerende facturen (huur, energie, verzekeringen…). Die komen in de volgende fase.
      </section>
    </div>
  );
}
