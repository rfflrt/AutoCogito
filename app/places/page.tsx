import Link from "next/link";
import { Banner, Empty, PageHeader, Panel } from "@/components/hud/Panel";
import { PlaceMap } from "@/components/hud/PlaceMap";
import { SchematicMap } from "@/components/hud/SchematicMap";
import { listPlaces } from "@/lib/repo";
import { daysBetween, fmtDate, today } from "@/lib/dates";
import { pad2 } from "@/components/hud/viz";

export const dynamic = "force-dynamic";

export default async function PlacesPage({ searchParams }: { searchParams: Promise<{ q?: string; view?: string; all?: string }> }) {
  const { q = "", view, all } = await searchParams;
  const t = today();
  const ranked = listPlaces().sort((a, b) => b.n - a.n).map((p, i) => ({ ...p, rank: i + 1 }));
  const places = ranked.filter((p) => !q || p.name.toLowerCase().includes(q.replace(/^!/, "").toLowerCase()));
  const unlocated = ranked.filter((p) => p.lat === null).length;
  const top = ranked[0];
  const newThisYear = ranked.filter((p) => p.first && p.first >= `${t.slice(0, 4)}-01-01`).length;
  const index = all ? places : places.slice(0, 5);
  const slug = (n: string) => n.replace(/\s+/g, "-").toLowerCase();
  const last = (d: string | null) => {
    if (!d) return "—";
    const n = daysBetween(d, t);
    return n === 0 ? "today" : n === 1 ? "yesterday" : fmtDate(d, { day: "2-digit", month: "short" });
  };

  return (
    <>
      <PageHeader crumb="Spatial / Location index" title="Places" sub="Places are coordinates. Memories give them meaning." />

      <form action="/places" className="row-fill mb-5 flex flex-wrap items-center gap-4 px-4 py-2.5">
        <input name="q" defaultValue={q} placeholder="FIND LOCATION / !place" className="sys min-w-0 flex-1 bg-transparent py-1 text-[11px] text-ink outline-none placeholder:text-ink-2" />
        <span className="sys text-[10px] text-sig">{ranked.length} places</span>
        <span className="text-sig">/</span>
        <span className="sys text-[10px] text-sig">{ranked.length - unlocated} pinned</span>
      </form>

      {ranked.length === 0 ? (
        <Empty href="/write" cta="Write an entry">No places yet. Try <span className="text-tok-place">!Home</span> or <span className="text-tok-place">!Cafe-Luso</span>.</Empty>
      ) : (
        <>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_390px]">
            <Panel
              n={1}
              title="Spatial overview"
              bodyClass="p-4"
              right={
                <span className="flex gap-4">
                  <Link href="/places" className={view === "survey" ? "hover:text-ink" : "text-sig"}>Schematic</Link>
                  <Link href="/places?view=survey" className={view === "survey" ? "text-sig" : "hover:text-ink"}>Survey</Link>
                </span>
              }
            >
              {view === "survey" ? <PlaceMap places={places} height={520} /> : <SchematicMap places={places} height={520} />}
              {unlocated > 0 && <div className="sys mt-3 text-[10px] text-warn">{unlocated} unpinned · open a place to set its location</div>}
            </Panel>

            <Panel n={2} title="Location index" bodyClass="px-4 pb-4">
              <ul className="divide-y divide-line">
                {index.map((p) => (
                  <li key={p.key}>
                    <Link href={`/places/${encodeURIComponent(p.key)}`} className="group grid grid-cols-[56px_minmax(0,1fr)] gap-2 py-5">
                      <span className="num text-[30px] text-sig">{pad2(p.rank)}</span>
                      <span className="min-w-0">
                        <span className="disp block truncate text-[24px] text-ink group-hover:text-white">{p.name}</span>
                        <span className="block text-[11px] text-ink-2">!{slug(p.name)}</span>
                        <span className="sys mt-2 block text-[9px] text-ink-3">
                          {p.n} {p.n === 1 ? "visit" : "visits"} / {last(p.last)}{p.lat === null && <span className="text-warn"> / unpinned</span>}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {places.length > index.length && (
                <Link href={`/places?${new URLSearchParams({ q, ...(view ? { view } : {}), all: "1" })}`} className="hud-link mt-2 block border-t border-line pt-4">
                  View all {places.length} locations →
                </Link>
              )}
            </Panel>
          </div>

          {top && (
            <Link href={`/places/${encodeURIComponent(top.key)}`} className="block">
              <Banner className="mt-5 hover:brightness-125">
                <div>
                  <div className="sys text-[11px] text-ink">Most visited / {top.name}</div>
                  <div className="disp mt-1.5 text-[28px] text-white">A place to return to.</div>
                </div>
                <div className="sys ml-auto flex gap-6 text-[11px] text-ink">
                  <span>{ranked.length} places</span><span>•</span><span>{pad2(newThisYear)} new this year</span>
                </div>
              </Banner>
            </Link>
          )}
        </>
      )}
    </>
  );
}
