import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DueBadge } from "@/components/due-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { getCategoryNames } from "@/lib/data/categories";
import { isUuid } from "@/lib/actions";
import { getBill } from "@/lib/data/queries";
import { formatDate, todayInBrussels } from "@/lib/dates";
import { dueStatus } from "@/lib/due";
import { canWrite } from "@/lib/household";
import { centsToInput, toCents } from "@/lib/money";
import { FREQUENCY_LABELS } from "@/lib/recurring";
import { createClient } from "@/lib/supabase/server";
import type { Frequency } from "@/lib/types";
import { BillAttachments } from "../bill-attachments";
import { BillForm } from "../bill-form";

export const metadata: Metadata = { title: "Factuur" };

async function EditBill({ params }: { params: PageProps<"/facturen/[id]">["params"] }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [{ ctx, bill }, categories] = await Promise.all([getBill(id), getCategoryNames()]);
  if (!bill) notFound();
  const st = dueStatus(bill, todayInBrussels());

  const supabase = await createClient();
  const { data: attachments } = await supabase
    .from("documents")
    .select("id, title, file_name, mime_type")
    .eq("bill_id", bill.id)
    .order("created_at");

  let recurring: { id: string; label: string } | null = null;
  if (bill.recurring_id) {
    const { data: t } = await supabase
      .from("recurring_bills")
      .select("id, frequency, day_of_month, active")
      .eq("id", bill.recurring_id)
      .maybeSingle();
    if (t) {
      const freq = FREQUENCY_LABELS[t.frequency as Frequency]?.toLowerCase() ?? t.frequency;
      recurring = { id: t.id, label: `${freq}, op dag ${t.day_of_month}${t.active ? "" : " (gestopt)"}` };
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 pt-2">
        <h1 className="min-w-0 flex-1 truncate text-2xl font-semibold">{bill.name}</h1>
        <DueBadge kind={st.kind} label={st.label} />
      </div>
      {bill.status === "paid" && bill.paid_at ? (
        <p className="text-muted-foreground -mt-2 text-sm">
          Betaald op {formatDate(bill.paid_at.slice(0, 10))}
        </p>
      ) : null}
      <BillForm
        categories={categories}
        writable={canWrite(ctx.household.role)}
        initial={{
          id: bill.id,
          name: bill.name,
          amount: centsToInput(toCents(bill.amount)),
          due_date: bill.due_date,
          invoice_date: bill.invoice_date ?? "",
          category: bill.category,
          structured_ref: bill.structured_ref ?? "",
          iban: bill.iban ?? "",
          note: bill.note ?? "",
          via_visa: bill.via_visa,
          recurring,
        }}
      />
      <BillAttachments
        billId={bill.id}
        householdId={ctx.household.id}
        attachments={attachments ?? []}
        writable={canWrite(ctx.household.role)}
      />
    </>
  );
}

export default function BillPage({ params }: PageProps<"/facturen/[id]">) {
  return (
    <div className="flex flex-col gap-4">
      <Suspense fallback={<Skeleton className="mt-2 h-[560px] w-full rounded-2xl" />}>
        <EditBill params={params} />
      </Suspense>
    </div>
  );
}
