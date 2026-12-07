import type { Metadata } from "next";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { getCategoryNames } from "@/lib/data/categories";
import { todayInBrussels } from "@/lib/dates";
import { canWrite, requireSessionContext } from "@/lib/household";
import { scanEnabled } from "@/lib/scan";
import { ScanFlow } from "./scan-flow";

export const metadata: Metadata = { title: "Factuur scannen" };

// het lezen van een factuur kan even duren
export const maxDuration = 60;

async function Scan() {
  const [ctx, categories] = await Promise.all([requireSessionContext(), getCategoryNames()]);
  return (
    <ScanFlow
      householdId={ctx.household.id}
      categories={categories}
      today={todayInBrussels()}
      writable={canWrite(ctx.household.role)}
      scanEnabled={scanEnabled()}
    />
  );
}

export default function ScanPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="pt-2 text-2xl font-semibold">Factuur scannen</h1>
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-2xl" />}>
        <Scan />
      </Suspense>
    </div>
  );
}
