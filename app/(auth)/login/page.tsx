import type { Metadata } from "next";
import { Suspense } from "react";

import { BrandHeader } from "@/components/brand-mark";
import { Skeleton } from "@/components/ui/skeleton";
import { safeNextPath } from "@/lib/safe-redirect";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Inloggen" };

async function LoginFormWithParams({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : null);
  return <LoginForm next={next} linkError={params.fout === "link"} />;
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex min-h-dvh flex-col">
      <BrandHeader subtitle="Je facturen, vervaldagen en wat er elke maand overblijft." />
      <div className="mx-auto -mt-6 w-full max-w-sm px-4">
        <div className="bg-card rounded-3xl border p-5 shadow-[0_8px_24px_rgba(16,32,28,0.06)]">
          <Suspense fallback={<Skeleton className="h-72 w-full" />}>
            <LoginFormWithParams searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
      <p className="text-muted-foreground mx-6 mt-auto py-7 text-center text-xs">
        Je gegevens zijn alleen zichtbaar voor jou en de leden van je huishouden.
      </p>
    </main>
  );
}
