import { ChevronRight, ScanLine } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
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
      <Link
        href="/facturen/scannen"
        className="bg-secondary text-secondary-foreground hover:bg-secondary/80 flex items-center gap-3 rounded-2xl p-4"
      >
        <span className="bg-card text-primary flex size-11 shrink-0 items-center justify-center rounded-xl">
          <ScanLine className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">Scan een factuur</span>
          <span className="block text-sm opacity-80">Foto of PDF: de app vult alles voor je in</span>
        </span>
        <ChevronRight className="size-5 shrink-0" aria-hidden />
      </Link>
      <Suspense fallback={<Skeleton className="h-[480px] w-full rounded-2xl" />}>
        <NewBill searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
