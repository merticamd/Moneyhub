import { Settings } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { BottomNav, TopNav } from "@/components/app-nav";
import { FlashToast } from "@/components/flash-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { requireSessionContext } from "@/lib/household";

async function HouseholdName() {
  const ctx = await requireSessionContext();
  return <span className="text-muted-foreground truncate text-xs">{ctx.household.name}</span>;
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-background/95 supports-[backdrop-filter]:bg-background/80 sticky top-0 z-30 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-3xl items-center justify-between gap-3 px-4">
          <Link href="/" className="flex min-w-0 flex-col leading-tight">
            <span className="font-display font-semibold">Moneyhub</span>
            <Suspense fallback={<Skeleton className="mt-1 h-3 w-24" />}>
              <HouseholdName />
            </Suspense>
          </Link>
          <div className="flex items-center gap-1">
            <TopNav />
            <Link
              href="/instellingen"
              aria-label="Instellingen"
              className="text-muted-foreground hover:text-foreground flex size-11 items-center justify-center rounded-full"
            >
              <Settings className="size-[22px]" />
            </Link>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-2 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-10">
        {children}
      </main>
      <BottomNav />
      <Suspense fallback={null}>
        <FlashToast />
      </Suspense>
    </div>
  );
}
