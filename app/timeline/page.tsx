import Link from "next/link";
import { X } from "lucide-react";
import { EntryCard } from "@/components/hud/EntryCard";
import { Empty, PageHeader } from "@/components/hud/Panel";
import { listEntries, listPeople, listPlaces, listTags } from "@/lib/repo";
import { MONTHS, parseYmd } from "@/lib/dates";

export const dynamic = "force-dynamic";
const PAGE = 20;

type SP = { person?: string; place?: string; tag?: string; from?: string; to?: string; page?: string };

export default async function Timeline({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1));
  const { entries, total } = listEntries({ ...sp, limit: PAGE, offset: (page - 1) * PAGE });
  const people = listPeople();
  const places = listPlaces();
  const tags = listTags();
  const pages = Math.ceil(total / PAGE);
  const qs = (patch: Partial<SP>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/timeline${p.toString() ? `?${p}` : ""}`;
  };
  const active = (["person", "place", "tag", "from", "to"] as const).filter((k) => sp[k]);

  let lastMonth = "";
  return (
    <>
      <PageHeader title="Timeline" sub={`${total} entr${total === 1 ? "y" : "ies"}${active.length ? " matching filters" : ""}`} />

      <form className="hud-panel mb-4 grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-6" action="/timeline">
        <select name="person" defaultValue={sp.person ?? ""} className="hud-input" aria-label="Person">
          <option value="">any person</option>
          {people.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.n})</option>)}
        </select>
        <select name="place" defaultValue={sp.place ?? ""} className="hud-input" aria-label="Place">
          <option value="">any place</option>
          {places.map((p) => <option key={p.key} value={p.key}>{p.name} ({p.n})</option>)}
        </select>
        <select name="tag" defaultValue={sp.tag ?? ""} className="hud-input" aria-label="Tag">
          <option value="">any tag</option>
          {tags.map((t) => <option key={t.name} value={t.name}>#{t.name} ({t.n})</option>)}
        </select>
        <input type="date" name="from" defaultValue={sp.from} className="hud-input" aria-label="From" />
        <input type="date" name="to" defaultValue={sp.to} className="hud-input" aria-label="To" />
        <button className="hud-btn hud-btn-blue justify-center">Filter</button>
      </form>

      {active.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {active.map((k) => (
            <Link key={k} href={qs({ [k]: undefined, page: undefined })} className="hud-chip">
              {k}: <span className="text-ink">{sp[k]}</span> <X size={11} />
            </Link>
          ))}
          <Link href="/timeline" className="hud-label self-center hover:text-neon">clear all</Link>
        </div>
      )}

      {entries.length === 0 ? (
        <Empty href="/write" cta="Write an entry">No entries here yet.</Empty>
      ) : (
        <div className="relative space-y-3 border-l border-line pl-5">
          {entries.map((e) => {
            const m = e.date.slice(0, 7);
            const header = m !== lastMonth;
            lastMonth = m;
            const d = parseYmd(e.date);
            return (
              <div key={e.id}>
                {header && (
                  <div className="-ml-5 mb-2 mt-6 flex items-center gap-3 first:mt-0">
                    <span className="h-2 w-2 -translate-x-[4.5px] rounded-full bg-neon" />
                    <span className="font-display text-lg font-extrabold tracking-wide text-ink">{MONTHS[d.getMonth()].toUpperCase()} {d.getFullYear()}</span>
                  </div>
                )}
                <EntryCard entry={e} />
              </div>
            );
          })}
        </div>
      )}

      {pages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-3 font-mono text-xs">
          {page > 1 ? <Link href={qs({ page: String(page - 1) })} className="hud-btn hud-btn-blue">← newer</Link> : <span />}
          <span className="text-ink-3">{page} / {pages}</span>
          {page < pages ? <Link href={qs({ page: String(page + 1) })} className="hud-btn hud-btn-blue">older →</Link> : <span />}
        </div>
      )}
    </>
  );
}
