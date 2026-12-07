import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { getCategoryNames } from "@/lib/data/categories";
import { isUuid } from "@/lib/actions";
import { getBillTemplate } from "@/lib/data/recurring";
import { canWrite } from "@/lib/household";
import { centsToInput, toCents } from "@/lib/money";
import { TemplateForm } from "../template-form";

export const metadata: Metadata = { title: "Vaste kost" };

async function EditTemplate({ params }: { params: PageProps<"/vaste-kosten/[id]">["params"] }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [{ ctx, template: t }, categories] = await Promise.all([getBillTemplate(id), getCategoryNames()]);
  if (!t) notFound();
  return (
    <>
      <div className="flex items-center gap-2 pt-2">
        <h1 className="min-w-0 flex-1 truncate text-2xl font-semibold">{t.name}</h1>
        {!t.active ? (
          <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-[11px] font-semibold">Gestopt</span>
        ) : null}
      </div>
      <TemplateForm
        categories={categories}
        writable={canWrite(ctx.household.role)}
        initial={{
          kind: "bill",
          id: t.id,
          name: t.name,
          amount: centsToInput(toCents(t.amount)),
          frequency: t.frequency,
          day_of_month: String(t.day_of_month),
          end_date: t.end_period ? `${t.end_period}-01` : "",
          active: t.active,
          category: t.category,
          structured_ref: t.structured_ref ?? "",
          iban: t.iban ?? "",
          note: t.note ?? "",
          via_visa: t.via_visa,
          amount_is_estimate: t.amount_is_estimate,
        }}
      />
    </>
  );
}

export default function TemplatePage({ params }: PageProps<"/vaste-kosten/[id]">) {
  return (
    <div className="flex flex-col gap-4">
      <Suspense fallback={<Skeleton className="mt-2 h-[560px] w-full rounded-2xl" />}>
        <EditTemplate params={params} />
      </Suspense>
    </div>
  );
}
