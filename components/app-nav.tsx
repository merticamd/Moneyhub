"use client";

import { Archive, CalendarDays, Home, Plus, Repeat } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/", label: "Overzicht", icon: Home },
  { href: "/kalender", label: "Kalender", icon: CalendarDays },
  { href: "/vaste-kosten", label: "Vaste kosten", icon: Repeat },
  { href: "/archief", label: "Archief", icon: Archive },
] as const;

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({ href, label, icon: Icon, pathname }: (typeof ITEMS)[number] & { pathname: string | null }) {
  const active = pathname !== null && isActive(pathname, href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-14 flex-col items-center justify-center gap-1 text-[11px]",
        active ? "text-primary font-semibold" : "text-muted-foreground",
      )}
    >
      <Icon className="size-[22px]" aria-hidden="true" />
      {label}
    </Link>
  );
}

/** Onderbalk op gsm met de grote +-knop in het midden. */
function BottomNavView({ pathname }: { pathname: string | null }) {
  return (
    <nav
      aria-label="Hoofdmenu"
      className="bg-card fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="mx-auto grid h-[76px] max-w-md grid-cols-5 items-center">
        <NavLink {...ITEMS[0]} pathname={pathname} />
        <NavLink {...ITEMS[1]} pathname={pathname} />
        <Link
          href="/facturen/nieuw"
          aria-label="Factuur toevoegen"
          className="bg-primary text-primary-foreground -mt-6 flex size-14 items-center justify-center justify-self-center rounded-full shadow-[0_6px_16px_rgba(14,107,92,0.35)]"
        >
          <Plus className="size-[26px]" strokeWidth={2.5} />
        </Link>
        <NavLink {...ITEMS[2]} pathname={pathname} />
        <NavLink {...ITEMS[3]} pathname={pathname} />
      </div>
    </nav>
  );
}

/** Menu bovenaan op grotere schermen. */
function TopNavView({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Hoofdmenu" className="hidden md:block">
      <ul className="flex items-center gap-1">
        {ITEMS.map(({ href, label }) => {
          const active = pathname !== null && isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-11 items-center rounded-xl px-3 text-sm font-semibold",
                  active ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </Link>
            </li>
          );
        })}
        <li>
          <Link
            href="/facturen/nieuw"
            className="bg-primary text-primary-foreground ml-2 inline-flex h-11 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold"
          >
            <Plus className="size-4" /> Factuur
          </Link>
        </li>
      </ul>
    </nav>
  );
}

// usePathname() is runtime-data: de actieve markering streamt in binnen Suspense.
function BottomNavActive() {
  return <BottomNavView pathname={usePathname()} />;
}
function TopNavActive() {
  return <TopNavView pathname={usePathname()} />;
}

export function BottomNav() {
  return (
    <Suspense fallback={<BottomNavView pathname={null} />}>
      <BottomNavActive />
    </Suspense>
  );
}

export function TopNav() {
  return (
    <Suspense fallback={<TopNavView pathname={null} />}>
      <TopNavActive />
    </Suspense>
  );
}
