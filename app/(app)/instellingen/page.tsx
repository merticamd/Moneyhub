import { KeyRound, LogOut } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";

import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getCategories } from "@/lib/data/categories";
import { canWrite, requireSessionContext } from "@/lib/household";
import { ROLE_LABELS } from "@/lib/types";
import { createClient } from "@/lib/supabase/server";
import { renameHousehold, updateDisplayName } from "./actions";
import { CalendarFeed } from "./calendar-feed";
import { CategorySettings } from "./category-settings";
import { NameForm } from "./name-form";

export const metadata: Metadata = { title: "Instellingen" };

async function AccountSettings() {
  const ctx = await requireSessionContext();
  const supabase = await createClient();
  const categories = await getCategories();
  const { data: feed } = await supabase
    .from("calendar_feeds")
    .select("token")
    .eq("user_id", ctx.user.id)
    .eq("household_id", ctx.household.id)
    .is("revoked_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
          <CardDescription>Ingelogd als {ctx.user.email}</CardDescription>
        </CardHeader>
        <CardContent>
          <NameForm
            action={updateDisplayName}
            name="display_name"
            label="Je naam"
            defaultValue={ctx.displayName ?? ""}
          />
          <Button asChild variant="outline" className="mt-4 w-full">
            <Link href="/wachtwoord-instellen">
              <KeyRound />
              Wachtwoord wijzigen
            </Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Huishouden</CardTitle>
          <CardDescription>Je rol: {ROLE_LABELS[ctx.household.role]}</CardDescription>
        </CardHeader>
        <CardContent>
          <NameForm
            action={renameHousehold}
            name="name"
            label="Naam van het huishouden"
            defaultValue={ctx.household.name}
            disabled={ctx.household.role !== "owner"}
          />
        </CardContent>
      </Card>

      <Card id="categorieen" className="scroll-mt-20">
        <CardHeader>
          <CardTitle>Categorieën</CardTitle>
          <CardDescription>Kies zelf in welke groepen je je kosten indeelt</CardDescription>
        </CardHeader>
        <CardContent>
          <CategorySettings categories={categories} writable={canWrite(ctx.household.role)} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Agenda-abonnement</CardTitle>
          <CardDescription>Je facturen in de agenda van je gsm of Google Agenda</CardDescription>
        </CardHeader>
        <CardContent>
          <CalendarFeed initialToken={feed?.token ?? null} />
        </CardContent>
      </Card>
    </>
  );
}

function AccountSkeleton() {
  return (
    <>
      <Skeleton className="h-44 w-full rounded-xl" />
      <Skeleton className="h-44 w-full rounded-xl" />
    </>
  );
}

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="pt-2 text-2xl font-semibold">Instellingen</h1>

      <Suspense fallback={<AccountSkeleton />}>
        <AccountSettings />
      </Suspense>

      <Card>
        <CardHeader>
          <CardTitle>Weergave</CardTitle>
        </CardHeader>
        <CardContent>
          <ThemeToggle />
        </CardContent>
      </Card>

      <form action="/auth/signout" method="post">
        <Button type="submit" variant="outline" className="w-full">
          <LogOut />
          Afmelden
        </Button>
      </form>
    </div>
  );
}
