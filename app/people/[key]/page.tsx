import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, ChipList } from "@/components/hud/Bits";
import { EntryCard } from "@/components/hud/EntryCard";
import { PageHeader, Panel } from "@/components/hud/Panel";
import { StatTile } from "@/components/hud/StatTile";
import { Bars } from "@/components/hud/Charts";
import { NotesEditor } from "@/components/hud/NotesEditor";
import { listEntries, personDetail } from "@/lib/repo";
import { daysBetween, fmtDate, today } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function PersonPage({ params }: { params: Promise<{ key: string }> }) {
  const key = decodeURIComponent((await params).key);
  const p = personDetail(key);
  if (!p) notFound();
  const { entries, total } = listEntries({ person: key, limit: 15 });
  const since = p.last ? daysBetween(p.last, today()) : null;
  const moodDelta = p.mood.v !== null && p.overallMood !== null ? p.mood.v - p.overallMood : null;

  return (
    <>
      <PageHeader
        title={p.name}
        sub={<Link href="/people" className="hud-label hover:text-neon">← all people</Link>}
        right={<Avatar name={p.name} size={52} />}
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Mentions" value={p.n} />
        <StatTile label="First mention" value={p.first ? fmtDate(p.first, { day: "2-digit", month: "short", year: "2-digit" }) : "—"} />
        <StatTile label="Last seen" value={since ?? "—"} unit={since !== null ? "days ago" : undefined} sub={p.last ? fmtDate(p.last) : ""} />
        <StatTile
          label="Mood together"
          value={p.mood.v !== null ? p.mood.v : null}
          unit="/10"
          sub={moodDelta !== null ? `${moodDelta >= 0 ? "+" : ""}${moodDelta.toFixed(1)} vs your average (${p.mood.n} days)` : "no mood data"}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Panel title="Mentions per month" kicker="P1" className="lg:col-span-2">
          <Bars data={p.monthly.map((m) => ({ label: m.month, value: m.n }))} name="Mentions" labelFormat="month" />
        </Panel>
        <Panel title="Notes" kicker="P2">
          <NotesEditor endpoint={`/api/people/${encodeURIComponent(key)}`} initial={p.notes} />
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <Panel title="Often with" kicker="P3">
          <ChipList items={p.withPeople.map((x) => ({ label: x.name, n: x.n, href: `/people/${encodeURIComponent(x.key)}`, cls: "text-tok-person" }))} />
        </Panel>
        <Panel title="Places together" kicker="P4">
          <ChipList items={p.atPlaces.map((x) => ({ label: x.name, n: x.n, href: `/places/${encodeURIComponent(x.key)}`, cls: "text-tok-place" }))} />
        </Panel>
        <Panel title="Topics" kicker="P5">
          <ChipList items={p.tags.map((x) => ({ label: `#${x.name}`, n: x.n, href: `/timeline?tag=${encodeURIComponent(x.name)}&person=${encodeURIComponent(key)}`, cls: "text-tok-tag" }))} />
        </Panel>
      </div>

      <div className="mb-3 mt-8 flex items-center">
        <h2 className="font-cond text-sm font-semibold uppercase tracking-[0.2em] text-ink-2">Shared moments</h2>
        {total > 15 && <Link href={`/timeline?person=${encodeURIComponent(key)}`} className="hud-label ml-auto hover:text-neon">all {total} →</Link>}
      </div>
      <div className="space-y-3">{entries.map((e) => <EntryCard key={e.id} entry={e} />)}</div>
    </>
  );
}
