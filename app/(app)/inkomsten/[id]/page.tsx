import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { isUuid } from "@/lib/actions";
import { getIncome } from "@/lib/data/queries";
import { periodOf } from "@/lib/dates";
import { canWrite } from "@/lib/household";
import { centsToInput, toCents } from "@/lib/money";
import { IncomeForm } from "../income-form";

export const metadata: Metadata = { title: "Inkomen" };

async function EditIncome({ params }: { params: PageProps<"/inkomsten/[id]">["params"] }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { ctx, income } = await getIncome(id);
  if (!income) notFound();
  return (
    <>
      <h1 className="pt-2 text-2xl font-semibold">{income.description}</h1>
      <section className="bg-card rounded-2xl border p-4">
        <IncomeForm
          writable={canWrite(ctx.household.role)}
          initial={{
            id: income.id,
            description: income.description,
            amount: centsToInput(toCents(income.amount)),
            received_on: income.received_on,
            recurring: income.recurring_id !== null,
          }}
        />
      </section>
      <Link href={`/inkomsten?m=${periodOf(income.received_on)}`} className="text-primary py-2 text-center text-[15px] font-semibold">
        Terug naar inkomsten
      </Link>
    </>
  );
}

export default function IncomeDetailPage({ params }: PageProps<"/inkomsten/[id]">) {
  return (
    <div className="flex flex-col gap-4">
      <Suspense fallback={<Skeleton className="mt-2 h-80 w-full rounded-2xl" />}>
        <EditIncome params={params} />
      </Suspense>
    </div>
  );
}
