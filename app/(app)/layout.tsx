import Link from "next/link";
import { Suspense } from "react";

import { BottomNav, TopNav } from "@/components/app-nav";
import { Skeleton } from "@/components/ui/skeleton";
import { requireSessionContext } from "@/lib/household";

async function HouseholdName() {
  const ctx = await requireSessionContext();
  return <span className="text-muted-foreground truncate text-xs">{ctx.household.name}</span>;
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between gap-4 px-4">
          <Link href="/" className="flex min-w-0 flex-col leading-tight">
            <span className="font-semibold">Moneyhub</span>
            <Suspense fallback={<Skeleton className="mt-1 h-3 w-24" />}>
              <HouseholdName />
            </Suspense>
          </Link>
          <TopNav />
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-4 pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-8">
        {children}
      </main>
      <BottomNav />
    </div>
  );
}
