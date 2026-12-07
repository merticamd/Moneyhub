import { ChevronRight, FileText, Folder, ImageIcon, Lock, Paperclip, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { DocumentDelete } from "@/components/document-delete";
import { DocumentUpload } from "@/components/document-upload";
import { DueBadge } from "@/components/due-badge";
import { Skeleton } from "@/components/ui/skeleton";
import { isUuid } from "@/lib/actions";
import { getArchiveBills, getArchiveDocuments } from "@/lib/data/queries";
import { formatDate, periodLabel } from "@/lib/dates";
import { dueStatus } from "@/lib/due";
import { childFolders, deepCount, folderPath } from "@/lib/folders";
import { canWrite } from "@/lib/household";
import { formatEuro, toCents } from "@/lib/money";
import { stringParam } from "@/lib/period-param";
import { cn } from "@/lib/utils";
import { FolderActions } from "./folder-actions";

export const metadata: Metadata = { title: "Archief" };

type SP = Awaited<PageProps<"/archief">["searchParams"]>;

function SearchBox({ tab, q, placeholder, folder }: { tab: string; q: string; placeholder: string; folder?: string }) {
  return (
    <form action="/archief" className="bg-card flex h-12 items-center gap-2 rounded-xl border-[1.5px] border-input pl-3" role="search">
      <input type="hidden" name="tab" value={tab} />
      {folder ? <input type="hidden" name="map" value={folder} /> : null}
      <Search className="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
      <label htmlFor="archief-q" className="sr-only">
        Zoeken
      </label>
      <input
        id="archief-q"
        type="search"
        name="q"
        defaultValue={q}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-base outline-none"
      />
      <button type="submit" className="text-primary h-full px-3 text-sm font-semibold">
        Zoek
      </button>
    </form>
  );
}

async function InvoicesTab({ sp }: { sp: SP }) {
  const q = stringParam(sp.q);
  const statusRaw = stringParam(sp.status);
  const status = statusRaw === "open" || statusRaw === "paid" || statusRaw === "visa" ? statusRaw : undefined;
  const { bills, today } = await getArchiveBills({ q, status });

  const groups = new Map<string, typeof bills>();
  for (const b of bills) {
    const list = groups.get(b.period) ?? [];
    list.push(b);
    groups.set(b.period, list);
  }
  const chip = (key: string, label: string) => {
    const active = (status ?? "") === key;
    const params = new URLSearchParams({ tab: "facturen" });
    if (q) params.set("q", q);
    if (key) params.set("status", key);
    return (
      <Link
        key={key}
        href={`/archief?${params}`}
        aria-current={active ? "true" : undefined}
        className={cn(
          "flex h-10 items-center rounded-full border-[1.5px] px-3.5 text-sm font-medium",
          active ? "border-primary bg-secondary text-secondary-foreground" : "border-input bg-card",
        )}
      >
        {label}
      </Link>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <SearchBox tab="facturen" q={q} placeholder="Zoek een factuur op naam" />
      <div className="flex gap-2">
        {chip("", "Alles")}
        {chip("open", "Open")}
        {chip("paid", "Betaald")}
        {chip("visa", "Visa")}
      </div>
      {status === "visa" && bills.length > 0 ? (
        <p className="bg-card rounded-2xl border p-4 text-sm">
          Totaal met Visa{q ? ` voor “${q}”` : ""}:{" "}
          <b className="tabular-nums">{formatEuro(bills.reduce((t, b) => t + toCents(b.amount), 0))}</b> ·{" "}
          {bills.length === 1 ? "1 kost" : `${bills.length} kosten`}
        </p>
      ) : null}
      {bills.length === 0 ? (
        <p className="bg-card text-muted-foreground rounded-2xl border p-6 text-center text-sm">
          {q ? `Geen facturen gevonden voor “${q}”.` : "Nog geen facturen."}
        </p>
      ) : null}
      {[...groups.entries()].map(([period, list]) => (
        <section key={period} className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between px-1 pt-1">
            <h2 className="text-base font-semibold">{periodLabel(period)}</h2>
            <span className="text-muted-foreground text-xs tabular-nums">
              {list.length} · {formatEuro(list.reduce((t, b) => t + toCents(b.amount), 0))}
            </span>
          </div>
          <ul className="bg-card overflow-hidden rounded-2xl border">
            {list.map((b, i) => {
              const st = dueStatus(b, today);
              return (
                <li key={b.id} className={cn(i > 0 && "border-t")}>
                  <Link href={`/facturen/${b.id}`} className="hover:bg-accent/50 flex items-center gap-3 px-4 py-3">
                    <span className="bg-secondary text-secondary-foreground flex size-10 shrink-0 items-center justify-center rounded-xl">
                      <FileText className="size-[18px]" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-[15px] font-semibold">
                        <span className="truncate">{b.name}</span>
                        {b.documents.length > 0 ? (
                          <Paperclip className="text-muted-foreground size-3.5 shrink-0" aria-label="Met bijlage" />
                        ) : null}
                      </span>
                      <span className="text-muted-foreground block truncate text-xs">
                        {formatDate(b.due_date)} · {b.category}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block text-[15px] font-semibold tabular-nums">{formatEuro(toCents(b.amount))}</span>
                      <DueBadge kind={st.kind} label={st.label} className="mt-0.5" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

async function DocumentsTab({ sp }: { sp: SP }) {
  const q = stringParam(sp.q);
  const mapRaw = stringParam(sp.map);
  const folderId = isUuid(mapRaw) ? mapRaw : null;
  const { ctx, folders, documents, docCountByFolder } = await getArchiveDocuments({ folderId, q });
  const path = folderPath(folders, folderId);
  const current = path.at(-1) ?? null;
  const kids = q ? [] : childFolders(folders, current?.id ?? null);
  const writable = canWrite(ctx.household.role);
  const href = (id: string | null) => (id ? `/archief?tab=documenten&map=${id}` : "/archief?tab=documenten");
  const parentHref = href(path.at(-2)?.id ?? null);
  const folderName = new Map(folders.map((f) => [f.id, f.name]));

  return (
    <div className="flex flex-col gap-3">
      <SearchBox tab="documenten" q={q} placeholder="Zoek een document op titel" />

      {!q ? (
        <nav aria-label="Mappen" className="flex flex-wrap items-center gap-1 text-sm">
          <Link href={href(null)} className={cn("rounded-lg px-1.5 py-2", current ? "text-primary font-semibold" : "font-semibold")}>
            Documenten
          </Link>
          {path.map((f, i) => (
            <span key={f.id} className="flex items-center gap-1">
              <ChevronRight className="text-muted-foreground size-4" aria-hidden="true" />
              {i === path.length - 1 ? (
                <span className="px-1.5 py-2 font-semibold" aria-current="page">
                  {f.name}
                </span>
              ) : (
                <Link href={href(f.id)} className="text-primary rounded-lg px-1.5 py-2 font-semibold">
                  {f.name}
                </Link>
              )}
            </span>
          ))}
        </nav>
      ) : null}

      {folderId && !current ? (
        <p className="bg-card text-muted-foreground rounded-2xl border p-6 text-center text-sm">Deze map bestaat niet (meer).</p>
      ) : null}

      {kids.length > 0 ? (
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {kids.map((f) => {
            const n = deepCount(folders, docCountByFolder, f.id);
            const sub = childFolders(folders, f.id).length;
            return (
              <li key={f.id}>
                <Link href={href(f.id)} className="bg-card hover:bg-accent/50 flex h-full flex-col gap-2 rounded-2xl border p-3.5">
                  <span
                    className={cn(
                      "flex size-10 items-center justify-center rounded-xl",
                      f.is_system ? "bg-success-soft text-success-soft-foreground" : "bg-secondary text-secondary-foreground",
                    )}
                  >
                    <Folder className="size-5" aria-hidden="true" />
                  </span>
                  <span className="flex items-center gap-1 text-[15px] font-semibold">
                    <span className="truncate">{f.name}</span>
                    {f.is_system ? <Lock className="text-muted-foreground size-3 shrink-0" aria-label="Vaste map" /> : null}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {n === 1 ? "1 document" : `${n} documenten`}
                    {sub > 0 ? ` · ${sub} ${sub === 1 ? "submap" : "submappen"}` : ""}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}

      {documents.length > 0 ? (
        <ul className="bg-card overflow-hidden rounded-2xl border">
          {documents.map((d, i) => (
            <li key={d.id} className={cn("flex items-center gap-1 pr-2", i > 0 && "border-t")}>
              <a
                href={`/api/documenten/${d.id}`}
                target="_blank"
                rel="noopener"
                className="hover:bg-accent/50 flex min-w-0 flex-1 items-center gap-3 py-3 pl-4"
              >
                <span className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-xl">
                  {d.mime_type?.startsWith("image/") ? (
                    <ImageIcon className="size-[18px]" aria-hidden="true" />
                  ) : (
                    <FileText className="size-[18px]" aria-hidden="true" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{d.title}</span>
                  <span className="text-muted-foreground block truncate text-xs">
                    {[
                      d.document_date ? formatDate(d.document_date) : null,
                      q && d.folder_id ? folderName.get(d.folder_id) : null,
                      d.valid_until ? `geldig tot ${formatDate(d.valid_until)}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Tik om te openen"}
                  </span>
                </span>
              </a>
              {writable ? <DocumentDelete id={d.id} title={d.title} /> : null}
            </li>
          ))}
        </ul>
      ) : (folderId && current) || q ? (
        <p className="bg-card text-muted-foreground rounded-2xl border p-6 text-center text-sm">
          {q ? `Geen documenten gevonden voor “${q}”.` : "Nog geen documenten in deze map."}
        </p>
      ) : null}

      {writable && !q && (current || !folderId) ? (
        <DocumentUpload key={`up-${current?.id ?? "root"}`} householdId={ctx.household.id} folderId={current?.id ?? null} folderName={current?.name} />
      ) : null}

      {writable && !q && (current || !folderId) ? (
        <FolderActions
          key={current?.id ?? "root"}
          parentId={current?.id ?? null}
          current={current ? { id: current.id, name: current.name, is_system: current.is_system } : null}
          canDelete={current ? deepCount(folders, docCountByFolder, current.id) === 0 : false}
          parentHref={parentHref}
        />
      ) : null}
    </div>
  );
}

async function Archive({ searchParams }: { searchParams: PageProps<"/archief">["searchParams"] }) {
  const sp = await searchParams;
  const tab = stringParam(sp.tab) === "documenten" ? "documenten" : "facturen";
  const tabLink = (key: string, label: string) => (
    <Link
      href={`/archief?tab=${key}`}
      role="tab"
      aria-selected={tab === key}
      className={cn(
        "flex h-10 items-center justify-center rounded-[9px] text-[15px] font-semibold",
        tab === key ? "bg-card text-foreground shadow-xs" : "text-muted-foreground",
      )}
    >
      {label}
    </Link>
  );
  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" className="bg-muted grid grid-cols-2 rounded-xl p-1">
        {tabLink("facturen", "Facturen")}
        {tabLink("documenten", "Documenten")}
      </div>
      {tab === "facturen" ? <InvoicesTab sp={sp} /> : <DocumentsTab sp={sp} />}
    </div>
  );
}

export default function ArchivePage({ searchParams }: PageProps<"/archief">) {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="pt-2 text-2xl font-semibold">Archief</h1>
      <Suspense
        fallback={
          <div className="flex flex-col gap-3">
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
        }
      >
        <Archive searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
