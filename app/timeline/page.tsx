import Link from "next/link";
import { X } from "lucide-react";
import { Empty, PageHeader } from "@/components/hud/Panel";
import { TagText, TokenRow } from "@/components/hud/TagText";
import { listCollections, listEntries, listPeople, listPlaces, listTags, monthStats } from "@/lib/repo";
import { parse } from "@/lib/parser";
import { entryTime, entryTitle, firstPara } from "@/lib/entryText";
import { MONTHS, parseYmd, weekday } from "@/lib/dates";
import { pad2 } from "@/components/hud/viz";

export const dynamic = "force-dynamic";
const PAGE = 20;
const FULL_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type SP = { person?: string; place?: string; tag?: string; collection?: string; from?: string; to?: string; page?: string };

export default async function Timeline({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1));
  const { entries, total } = listEntries({ ...sp, limit: PAGE, offset: (page - 1) * PAGE });
  const people = listPeople();
  const places = listPlaces();
  const tags = listTags();
  const collections = listCollections();
  const months = monthStats();
  const pages = Math.ceil(total / PAGE);
  const qs = (patch: Partial<SP>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/timeline${p.toString() ? `?${p}` : ""}`;
  };
  const active = (["person", "place", "tag", "collection", "from", "to"] as const).filter((k) => sp[k]);
  const firstMonth = entries[0] ? parseYmd(entries[0].date) : null;

  let lastMonth = "";
  return (
    <>
      <PageHeader crumb="Archive / Chronology" title="Timeline" sub="Your days, in sequence. No signal is insignificant." />

      <form action="/timeline" className="row-fill mb-2 flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
        <span className="sys text-[11px] text-data">
          {active.length ? "Filtered" : "All entries"} &nbsp;{total.toLocaleString("en-GB")}
          {firstMonth && <> &nbsp;&nbsp;/&nbsp;&nbsp; {FULL_MONTHS[firstMonth.getMonth()]} {firstMonth.getFullYear()}</>}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Select name="person" value={sp.person} label="Person" options={people.map((p) => [p.key, `@${p.name}`])} />
          <Select name="place" value={sp.place} label="Place" options={places.map((p) => [p.key, `!${p.name}`])} />
          <Select name="tag" value={sp.tag} label="Topic" options={tags.map((t) => [t.name, `#${t.name}`])} />
          {collections.length > 0 && <Select name="collection" value={sp.collection} label="Collection" options={collections.map((c) => [c.key, c.name])} />}
          <input type="date" name="from" defaultValue={sp.from} className="hud-input !w-auto !border-0 !bg-transparent !py-1 !text-[11px] text-sig" aria-label="From" />
          <input type="date" name="to" defaultValue={sp.to} className="hud-input !w-auto !border-0 !bg-transparent !py-1 !text-[11px] text-sig" aria-label="To" />
          <button className="hud-link px-2">Apply ↵</button>
        </div>
      </form>

      {active.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-4 px-1 py-2">
          {active.map((k) => (
            <Link key={k} href={qs({ [k]: undefined, page: undefined })} className="hud-chip">
              <span className="sys text-[10px] text-ink-3">{k}</span> <span className="text-data">{sp[k]}</span> <X size={11} />
            </Link>
          ))}
          <Link href="/timeline" className="hud-link">Clear all</Link>
        </div>
      )}

      {entries.length === 0 ? (
        <Empty href="/write" cta="Write an entry">No entries here yet.</Empty>
      ) : (
        <div>
          {entries.map((e) => {
            const m = e.date.slice(0, 7);
            const header = m !== lastMonth;
            lastMonth = m;
            const d = parseYmd(e.date);
            const ms = months.get(m);
            const { title, rest } = entryTitle(e.body);
            const mood = parse(e.body).metrics.find((x) => x.key === "mood")?.value ?? null;
            return (
              <div key={e.id}>
                {header && (
                  <div className="mb-2 mt-10 flex flex-wrap items-end gap-x-8 gap-y-1 first:mt-6">
                    <h2 className="title-card text-[40px] text-sig">{FULL_MONTHS[d.getMonth()]}{d.getFullYear() !== new Date().getFullYear() && ` ${d.getFullYear()}`}</h2>
                    {ms && <span className="sys mb-1 ml-auto mr-[8.5rem] text-[10px] text-ink-3">{ms.entries} records &nbsp;/&nbsp; {ms.days} days logged</span>}
                  </div>
                )}
                <article className="group grid grid-cols-[86px_minmax(0,1fr)] gap-0">
                  <div className="pt-4">
                    <div className="num text-[40px] text-sig">{pad2(d.getDate())}</div>
                    <div className="sys mt-1 text-[10px] text-ink-3">{weekday(e.date).slice(0, 3)}</div>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_96px] border-b border-line py-4 pl-5" style={{ boxShadow: "inset 1px 0 0 var(--color-line-strong)" }}>
                    <div className="min-w-0">
                      <div className="sys text-[9px] text-ink-3">{entryTime(e.created_at)} / Daily record</div>
                      <Link href={`/write?id=${e.id}`} className="disp mt-2 block text-[26px] text-ink hover:text-white">{title}</Link>
                      {rest && <TagText body={clip(firstPara(rest), 220)} className="mt-1.5 max-w-2xl text-[13px] text-ink" />}
                      <TokenRow people={e.people} places={e.places} tags={e.tags} habits={parse(e.body).habits.filter((h) => !h.done).slice(0, 2)} className="mt-4 !text-[11px]" />
                    </div>
                    {mood !== null && (
                      <div className="pt-4 text-center">
                        <div className="num text-[38px] text-data">{pad2(mood)}</div>
                        <div className="sys mt-1 text-[9px] text-ink-3">Mood</div>
                      </div>
                    )}
                  </div>
                </article>
              </div>
            );
          })}
        </div>
      )}

      {pages > 1 && (
        <div className="sys mt-10 flex items-center justify-center gap-8 text-[11px]">
          {page > 1 ? <Link href={qs({ page: String(page - 1) })} className="hud-link">↑ Newer</Link> : <span />}
          <span className="text-ink-3">{page} / {pages}</span>
          {page < pages ? (
            <Link href={qs({ page: String(page + 1) })} className="hud-link">
              {nextLabel(entries[entries.length - 1]?.date)} ↓
            </Link>
          ) : <span />}
        </div>
      )}
    </>
  );
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s);
const nextLabel = (date?: string) => (date ? `Older / from ${MONTHS[parseYmd(date).getMonth()]}` : "Older");

function Select({ name, value, label, options }: { name: string; value?: string; label: string; options: [string, string][] }) {
  return (
    <select name={name} defaultValue={value ?? ""} aria-label={label}
      className="sys max-w-[150px] cursor-pointer appearance-none bg-transparent px-1 py-1 text-[10px] text-sig outline-none [&>option]:bg-panel [&>option]:text-ink">
      <option value="">{label}: all ▾</option>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
}
