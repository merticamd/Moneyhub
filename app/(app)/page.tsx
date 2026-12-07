import { Suspense } from "react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireSessionContext } from "@/lib/household";
import { ROLE_LABELS } from "@/lib/types";

async function Greeting() {
  const ctx = await requireSessionContext();
  const name = ctx.displayName ?? ctx.user.email ?? "";
  return (
    <div>
      <h1 className="text-2xl font-semibold">Dag {name}</h1>
      <p className="text-muted-foreground text-sm">
        {ctx.household.name} · {ROLE_LABELS[ctx.household.role]}
      </p>
    </div>
  );
}

function GreetingSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-40" />
    </div>
  );
}

export default function OverviewPage() {
  return (
    <div className="flex flex-col gap-4">
      <Suspense fallback={<GreetingSkeleton />}>
        <Greeting />
      </Suspense>

      <Card>
        <CardHeader>
          <CardDescription>Over na alle facturen</CardDescription>
          <CardTitle className="text-4xl tabular-nums">—</CardTitle>
        </CardHeader>
        <CardContent className="text-muted-foreground text-sm">
          Je account en huishouden zijn klaar. Facturen, inkomsten en het maandoverzicht volgen in de
          volgende fase.
        </CardContent>
      </Card>
    </div>
  );
}
