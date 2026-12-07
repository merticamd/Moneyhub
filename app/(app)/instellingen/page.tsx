import { KeyRound, LogOut } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";

import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { requireSessionContext } from "@/lib/household";
import { ROLE_LABELS } from "@/lib/types";
import { renameHousehold, updateDisplayName } from "./actions";
import { NameForm } from "./name-form";

export const metadata: Metadata = { title: "Instellingen" };

async function AccountSettings() {
  const ctx = await requireSessionContext();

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
