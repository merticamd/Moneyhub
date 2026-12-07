import type { Metadata } from "next";

import { BrandHeader } from "@/components/brand-mark";
import { SetPasswordForm } from "./form";

export const metadata: Metadata = { title: "Wachtwoord instellen" };

/** Bereikbaar na de herstellink (dan ben je ingelogd) of vanuit de instellingen. */
export default function SetPasswordPage() {
  return (
    <main className="flex min-h-dvh flex-col">
      <BrandHeader subtitle="Stel een nieuw wachtwoord in voor je account." />
      <div className="mx-auto -mt-6 w-full max-w-sm px-4">
        <div className="bg-card rounded-3xl border p-5 shadow-[0_8px_24px_rgba(16,32,28,0.06)]">
          <SetPasswordForm />
        </div>
      </div>
    </main>
  );
}
