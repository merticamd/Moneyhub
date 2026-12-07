/** Pure hulpfuncties voor de mappenboom (getest). */
export type FolderNode = { id: string; parent_id: string | null; name: string };

/** Pad van de hoofdmap tot en met `id` (lege lijst als de map niet bestaat). */
export function folderPath<T extends FolderNode>(folders: T[], id: string | null): T[] {
  if (!id) return [];
  const byId = new Map(folders.map((f) => [f.id, f]));
  const path: T[] = [];
  const seen = new Set<string>();
  let cur = byId.get(id);
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    path.unshift(cur);
    cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
  }
  return path;
}

export function childFolders<T extends FolderNode>(folders: T[], parentId: string | null): T[] {
  return folders.filter((f) => f.parent_id === parentId);
}

/** Aantal documenten in een map inclusief alle submappen. */
export function deepCount(folders: FolderNode[], counts: Map<string, number>, id: string): number {
  const kids = folders.filter((f) => f.parent_id === id);
  return (counts.get(id) ?? 0) + kids.reduce((t, k) => t + deepCount(folders, counts, k.id), 0);
}

/** Alle mappen die als nieuwe bovenliggende map kunnen dienen voor `id` (niet zichzelf of een submap). */
export function validMoveTargets<T extends FolderNode>(folders: T[], id: string): T[] {
  const blocked = new Set<string>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of folders) {
      if (f.parent_id && blocked.has(f.parent_id) && !blocked.has(f.id)) {
        blocked.add(f.id);
        grew = true;
      }
    }
  }
  return folders.filter((f) => !blocked.has(f.id));
}
