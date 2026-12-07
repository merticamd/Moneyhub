import type { Metadata } from "next";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { todayInBrussels } from "@/lib/dates";
import { canWrite, requireSessionContext } from "@/lib/household";
import { BillForm } from "../bill-form";

export const metadata: Metadata = { title: "Nieuwe factuur" };

async function NewBill() {
  const ctx = await requireSessionContext();
  return (
    <BillForm
      writable={canWrite(ctx.household.role)}
      initial={{
        name: "",
        amount: "",
        due_date: todayInBrussels(),
        invoice_date: "",
        category: "Overig",
        structured_ref: "",
        iban: "",
        note: "",
      }}
    />
  );
}

export default function NewBillPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="pt-2 text-2xl font-semibold">Nieuwe factuur</h1>
      <p className="text-muted-foreground -mt-2 text-sm">Scannen met de camera komt in een volgende fase.</p>
      <Suspense fallback={<Skeleton className="h-[480px] w-full rounded-2xl" />}>
        <NewBill />
      </Suspense>
    </div>
  );
}
