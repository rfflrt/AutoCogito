import Link from "next/link";
import { Search } from "lucide-react";
import { EntryCard } from "@/components/hud/EntryCard";
import { Empty, PageHeader } from "@/components/hud/Panel";
import { listEntries, listPeople, listPlaces, listTags } from "@/lib/repo";

export const dynamic = "force-dynamic";

type SP = { q?: string; person?: string; place?: string; tag?: string; from?: string; to?: string };

export default async function SearchPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const hasFilter = q || sp.person || sp.place || sp.tag || sp.from || sp.to;
  const res = hasFilter ? listEntries({ ...sp, q, limit: 50 }) : null;
  const lq = q.replace(/^[@!#]/, "").toLowerCase();
  const people = q ? listPeople().filter((p) => p.name.toLowerCase().includes(lq)).slice(0, 8) : [];
  const places = q ? listPlaces().filter((p) => p.name.toLowerCase().includes(lq)).slice(0, 8) : [];
  const tags = q ? listTags().filter((t) => t.name.includes(lq)).slice(0, 8) : [];
  const allPeople = listPeople(), allPlaces = listPlaces(), allTags = listTags();

  return (
    <>
      <PageHeader title="Search" sub="Full-text search across every entry. Accents and case are ignored, and words match by prefix." />
      <form action="/search" className="hud-panel mb-4 space-y-3 p-3">
        <div className="flex items-center gap-3">
          <Search size={18} className="text-neon" />
          <input name="q" defaultValue={q} autoFocus placeholder="coffee lisbon, guitar, “bad day”…" className="w-full bg-transparent font-mono text-lg text-ink outline-none placeholder:text-ink-3" />
          <button className="hud-btn hud-btn-blue">Scan</button>
        </div>
        <div className="grid gap-2 sm:grid-cols-5">
          <select name="person" defaultValue={sp.person ?? ""} className="hud-input" aria-label="Person">
            <option value="">any person</option>
            {allPeople.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </select>
          <select name="place" defaultValue={sp.place ?? ""} className="hud-input" aria-label="Place">
            <option value="">any place</option>
            {allPlaces.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </select>
          <select name="tag" defaultValue={sp.tag ?? ""} className="hud-input" aria-label="Tag">
            <option value="">any tag</option>
            {allTags.map((t) => <option key={t.name} value={t.name}>#{t.name}</option>)}
          </select>
          <input type="date" name="from" defaultValue={sp.from} className="hud-input" aria-label="From" />
          <input type="date" name="to" defaultValue={sp.to} className="hud-input" aria-label="To" />
        </div>
      </form>

      {(people.length > 0 || places.length > 0 || tags.length > 0) && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          {people.map((p) => <Link key={p.key} href={`/people/${encodeURIComponent(p.key)}`} className="hud-chip"><span className="text-tok-person">@{p.name}</span><span className="text-ink-3">{p.n}</span></Link>)}
          {places.map((p) => <Link key={p.key} href={`/places/${encodeURIComponent(p.key)}`} className="hud-chip"><span className="text-tok-place">!{p.name}</span><span className="text-ink-3">{p.n}</span></Link>)}
          {tags.map((t) => <Link key={t.name} href={`/timeline?tag=${encodeURIComponent(t.name)}`} className="hud-chip"><span className="text-tok-tag">#{t.name}</span><span className="text-ink-3">{t.n}</span></Link>)}
        </div>
      )}

      {res === null ? (
        <p className="text-ink-3">Type a query or pick a filter.</p>
      ) : res.entries.length === 0 ? (
        <Empty>No matches for that query.</Empty>
      ) : (
        <>
          <div className="hud-label mb-3">{res.total} result{res.total === 1 ? "" : "s"}{res.total > 50 ? " · showing top 50" : ""}</div>
          <div className="space-y-3">{res.entries.map((e) => <EntryCard key={e.id} entry={e} />)}</div>
        </>
      )}
    </>
  );
}
