import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { isUuid } from "@/lib/actions";
import { getIncomeTemplate } from "@/lib/data/recurring";
import { canWrite } from "@/lib/household";
import { centsToInput, toCents } from "@/lib/money";
import { TemplateForm } from "../../template-form";

export const metadata: Metadata = { title: "Vast inkomen" };

async function EditIncomeTemplate({ params }: { params: PageProps<"/vaste-kosten/inkomen/[id]">["params"] }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { ctx, template: t } = await getIncomeTemplate(id);
  if (!t) notFound();
  return (
    <>
      <h1 className="truncate pt-2 text-2xl font-semibold">{t.description}</h1>
      <TemplateForm
        categories={[]}
        writable={canWrite(ctx.household.role)}
        initial={{
          kind: "income",
          id: t.id,
          name: t.description,
          amount: centsToInput(toCents(t.amount)),
          frequency: t.frequency,
          day_of_month: String(t.day_of_month),
          end_date: t.end_period ? `${t.end_period}-01` : "",
          active: t.active,
        }}
      />
    </>
  );
}

export default function IncomeTemplatePage({ params }: PageProps<"/vaste-kosten/inkomen/[id]">) {
  return (
    <div className="flex flex-col gap-4">
      <Suspense fallback={<Skeleton className="mt-2 h-96 w-full rounded-2xl" />}>
        <EditIncomeTemplate params={params} />
      </Suspense>
    </div>
  );
}
