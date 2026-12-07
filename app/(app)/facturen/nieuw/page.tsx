import type { Metadata } from "next";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { getCategoryNames } from "@/lib/data/categories";
import { todayInBrussels } from "@/lib/dates";
import { canWrite, requireSessionContext } from "@/lib/household";
import { BillForm } from "../bill-form";

export const metadata: Metadata = { title: "Nieuwe factuur" };

async function NewBill({ searchParams }: { searchParams: PageProps<"/facturen/nieuw">["searchParams"] }) {
  const sp = await searchParams;
  const [ctx, categories] = await Promise.all([requireSessionContext(), getCategoryNames()]);
  return (
    <BillForm
      writable={canWrite(ctx.household.role)}
      categories={categories}
      startRecurring={sp.vast === "1"}
      initial={{
        name: "",
        amount: "",
        due_date: todayInBrussels(),
        invoice_date: "",
        category: "Overig",
        structured_ref: "",
        iban: "",
        note: "",
        via_visa: sp.visa === "1",
      }}
    />
  );
}

export default function NewBillPage({ searchParams }: PageProps<"/facturen/nieuw">) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="pt-2 text-2xl font-semibold">Nieuwe factuur</h1>
      <p className="text-muted-foreground -mt-2 text-sm">Scannen met de camera komt in een volgende fase.</p>
      <Suspense fallback={<Skeleton className="h-[480px] w-full rounded-2xl" />}>
        <NewBill searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
