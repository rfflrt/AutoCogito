import Link from "next/link";
import { MapPin } from "lucide-react";
import { Empty, Meter, PageHeader, Panel } from "@/components/hud/Panel";
import { PlaceMap } from "@/components/hud/PlaceMap";
import { listPlaces } from "@/lib/repo";
import { daysBetween, today } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function PlacesPage() {
  const places = listPlaces();
  const t = today();
  const max = Math.max(1, ...places.map((p) => p.n));
  const unlocated = places.filter((p) => p.lat === null).length;

  return (
    <>
      <PageHeader title="Places" sub={`${places.length} places · ${places.length - unlocated} on the map. Mention one with !Place.`} />
      {places.length === 0 ? (
        <Empty href="/write" cta="Write an entry">No places yet. Try <span className="text-tok-place">!Home</span> or <span className="text-tok-place">!Cafe-Luso</span>.</Empty>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Panel title="Map" kicker="GEO" bodyClass="p-2">
            <PlaceMap places={places} height={520} />
            {unlocated > 0 && <div className="px-2 pb-1 font-mono text-[11px] text-warn">{unlocated} place{unlocated === 1 ? " has" : "s have"} no location. Open one to pin it.</div>}
          </Panel>
          <div className="space-y-2">
            {places.map((p) => (
              <Link key={p.key} href={`/places/${encodeURIComponent(p.key)}`} className="hud-panel group block p-3 transition-colors hover:border-line-strong">
                <div className="flex items-center gap-3">
                  <MapPin size={16} className={p.lat !== null ? "text-tok-place" : "text-ink-3"} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-ink group-hover:text-tok-place">{p.name}</div>
                    <div className="font-mono text-[11px] text-ink-3">{p.last ? `last ${daysBetween(p.last, t)}d ago` : "—"}{p.lat === null ? " · unpinned" : ""}</div>
                  </div>
                  <div className="font-cond text-2xl font-semibold tabular-nums text-ink">{p.n}</div>
                </div>
                <div className="mt-2"><Meter value={p.n} max={max} color="var(--color-tok-place)" /></div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
