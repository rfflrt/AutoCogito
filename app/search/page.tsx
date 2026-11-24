import Link from "next/link";
import { CornerDownLeft } from "lucide-react";
import { EntryCard } from "@/components/hud/EntryCard";
import { Empty, PageHeader } from "@/components/hud/Panel";
import { listEntries, listPeople, listPlaces, listTags } from "@/lib/repo";
import { pad2 } from "@/components/hud/viz";

export const dynamic = "force-dynamic";

type SP = { q?: string; person?: string; place?: string; tag?: string; from?: string; to?: string };

export default async function SearchPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const hasFilter = q || sp.person || sp.place || sp.tag || sp.from || sp.to;
  const res = hasFilter ? listEntries({ ...sp, q, limit: 50 }) : null;
  const lq = q.replace(/^[@!#]/, "").toLowerCase();
  const allPeople = listPeople(), allPlaces = listPlaces(), allTags = listTags();
  const people = q ? allPeople.filter((p) => p.name.toLowerCase().includes(lq)).slice(0, 6) : [];
  const places = q ? allPlaces.filter((p) => p.name.toLowerCase().includes(lq)).slice(0, 6) : [];
  const tags = q ? allTags.filter((t) => t.name.includes(lq)).slice(0, 6) : [];
  const slug = (n: string) => n.replace(/\s+/g, "-").toLowerCase();
  const person = allPeople.find((p) => p.key === sp.person);
  const place = allPlaces.find((p) => p.key === sp.place);
  const queryLine = [
    q, person && `@${slug(person.name)}`, place && `!${slug(place.name)}`, sp.tag && `#${sp.tag}`,
    sp.from && `from ${sp.from}`, sp.to && `to ${sp.to}`,
  ].filter(Boolean).join(" AND ");

  return (
    <>
      <PageHeader crumb="Retrieval / Cross-reference" title="Search" sub="Find a moment. Follow a connection." />
      <form action="/search">
        <label className="glass mb-6 flex items-center gap-4 px-5 py-3">
          <span className="min-w-0 flex-1">
            <span className="sys block text-[10px] text-ink">Search archive</span>
            <input name="q" defaultValue={q} autoFocus placeholder="coffee, kyoto, “bad day”…"
              className="disp mt-1 w-full bg-transparent text-[26px] text-white outline-none placeholder:text-white/30" />
          </span>
          <button className="disp flex items-center gap-1.5 text-[18px] uppercase text-white"><CornerDownLeft size={16} /> Search</button>
        </label>

        <div className="grid gap-6 lg:grid-cols-[275px_minmax(0,1fr)]">
          <aside className="hud-panel h-fit px-4 pb-5">
            <div className="hud-head !mx-0"><h2 className="hud-tab">Refine query</h2></div>
            <div className="mt-5 space-y-5">
              <Field label="Person">
                <select name="person" defaultValue={sp.person ?? ""} className="hud-input text-tok-person">
                  <option value="">Any person</option>
                  {allPeople.map((p) => <option key={p.key} value={p.key}>@{slug(p.name)} · {p.name}</option>)}
                </select>
              </Field>
              <Field label="Place">
                <select name="place" defaultValue={sp.place ?? ""} className="hud-input text-tok-place">
                  <option value="">Any place</option>
                  {allPlaces.map((p) => <option key={p.key} value={p.key}>!{slug(p.name)}</option>)}
                </select>
              </Field>
              <Field label="Topic">
                <select name="tag" defaultValue={sp.tag ?? ""} className="hud-input text-tok-tag">
                  <option value="">Any topic</option>
                  {allTags.map((t) => <option key={t.name} value={t.name}>#{t.name}</option>)}
                </select>
              </Field>
              <Field label="Date range">
                <div className="space-y-1.5">
                  <input type="date" name="from" defaultValue={sp.from} className="hud-input" aria-label="From" />
                  <input type="date" name="to" defaultValue={sp.to} className="hud-input" aria-label="To" />
                </div>
              </Field>
              <div className="flex items-center justify-between pt-6">
                <Link href="/search" className="hud-link">Clear all filters</Link>
                <button className="hud-link">Apply ↵</button>
              </div>
            </div>
          </aside>

          <div className="min-w-0">
            {(people.length > 0 || places.length > 0 || tags.length > 0) && (
              <div className="mb-5 flex flex-wrap gap-x-5 gap-y-1 text-[12px]">
                <span className="sys text-[10px] text-ink-3">Entities</span>
                {people.map((p) => <Link key={p.key} href={`/people/${encodeURIComponent(p.key)}`} className="text-tok-person hover:underline">@{slug(p.name)} <span className="text-ink-3">{p.n}</span></Link>)}
                {places.map((p) => <Link key={p.key} href={`/places/${encodeURIComponent(p.key)}`} className="text-tok-place hover:underline">!{slug(p.name)} <span className="text-ink-3">{p.n}</span></Link>)}
                {tags.map((t) => <Link key={t.name} href={`/timeline?tag=${encodeURIComponent(t.name)}`} className="text-tok-tag hover:underline">#{t.name} <span className="text-ink-3">{t.n}</span></Link>)}
              </div>
            )}

            {res === null ? (
              <p className="pt-2 text-ink-3">Type a query or pick a filter. Accents and case are ignored, and words match by prefix.</p>
            ) : (
              <>
                <div className="mb-4 flex items-end justify-between">
                  <h2 className="disp text-[30px] uppercase text-ink">{pad2(res.total)} {res.total === 1 ? "match" : "matches"}</h2>
                  <span className="sys text-[10px] text-sig">{q ? "Relevance" : "Newest"}{res.total > 50 ? " · top 50" : ""}</span>
                </div>
                {res.entries.length === 0 ? (
                  <Empty>No matches for that query.</Empty>
                ) : (
                  <div className="space-y-4">{res.entries.map((e) => <EntryCard key={e.id} entry={e} />)}</div>
                )}
                <p className="sys mt-8 text-[10px] normal-case tracking-[0.02em] text-ink-3">QUERY: {queryLine}</p>
              </>
            )}
          </div>
        </div>
      </form>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="sys mb-2 block text-[9px] text-ink-2">{label}</span>
      {children}
    </label>
  );
}
