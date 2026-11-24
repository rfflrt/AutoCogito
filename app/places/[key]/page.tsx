import Link from "next/link";
import { notFound } from "next/navigation";
import { ChipList } from "@/components/hud/Bits";
import { EntryCard } from "@/components/hud/EntryCard";
import { PageHeader, Panel } from "@/components/hud/Panel";
import { StatTile } from "@/components/hud/StatTile";
import { Bars } from "@/components/hud/Charts";
import { NotesEditor } from "@/components/hud/NotesEditor";
import { PlaceMap } from "@/components/hud/PlaceMap";
import { listEntries, placeDetail } from "@/lib/repo";
import { daysBetween, fmtDate, today } from "@/lib/dates";
import { VIZ } from "@/components/hud/viz";

export const dynamic = "force-dynamic";

export default async function PlacePage({ params }: { params: Promise<{ key: string }> }) {
  const key = decodeURIComponent((await params).key);
  const p = placeDetail(key);
  if (!p) notFound();
  const { entries, total } = listEntries({ place: key, limit: 15 });
  const since = p.last ? daysBetween(p.last, today()) : null;
  const moodDelta = p.mood.v !== null && p.overallMood !== null ? p.mood.v - p.overallMood : null;

  return (
    <>
      <PageHeader title={p.name} sub={<Link href="/places" className="hud-label hover:text-neon">← all places</Link>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Visits" value={p.n} />
        <StatTile label="First visit" value={p.first ? fmtDate(p.first, { day: "2-digit", month: "short", year: "2-digit" }) : "—"} />
        <StatTile label="Last visit" value={since ?? "—"} unit={since !== null ? "days ago" : undefined} />
        <StatTile label="Mood here" value={p.mood.v} unit="/10"
          sub={moodDelta !== null ? `${moodDelta >= 0 ? "+" : ""}${moodDelta.toFixed(1)} vs your average` : "no mood data"} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title={p.lat !== null ? `Location · ${p.lat.toFixed(4)}, ${p.lng?.toFixed(4)}` : "Location · not set"} kicker="L1" bodyClass="p-2">
          <PlaceMap places={[p]} editKey={key} height={300} />
        </Panel>
        <div className="space-y-4">
          <Panel title="Visits per month" kicker="L2">
            <Bars data={p.monthly.map((m) => ({ label: m.month, value: m.n }))} name="Visits" color={VIZ[2]} height={150} labelFormat="month" />
          </Panel>
          <Panel title="Notes" kicker="L3">
            <NotesEditor endpoint={`/api/places/${encodeURIComponent(key)}`} initial={p.notes} placeholder="Address, what it's like, what to order…" />
          </Panel>
        </div>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Panel title="People here" kicker="L4">
          <ChipList items={p.people.map((x) => ({ label: x.name, n: x.n, href: `/people/${encodeURIComponent(x.key)}`, cls: "text-tok-person" }))} />
        </Panel>
        <Panel title="Topics" kicker="L5">
          <ChipList items={p.tags.map((x) => ({ label: `#${x.name}`, n: x.n, href: `/timeline?tag=${encodeURIComponent(x.name)}&place=${encodeURIComponent(key)}`, cls: "text-tok-tag" }))} />
        </Panel>
      </div>

      <div className="mb-3 mt-8 flex items-center">
        <h2 className="font-cond text-sm font-semibold uppercase tracking-[0.2em] text-ink-2">Moments here</h2>
        {total > 15 && <Link href={`/timeline?place=${encodeURIComponent(key)}`} className="hud-label ml-auto hover:text-neon">all {total} →</Link>}
      </div>
      <div className="space-y-3">{entries.map((e) => <EntryCard key={e.id} entry={e} />)}</div>
    </>
  );
}
