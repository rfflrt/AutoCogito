import Link from "next/link";
import { ArrowUpRight, Flame, PenLine } from "lucide-react";
import { Empty, PageHeader, Panel } from "@/components/hud/Panel";
import { StatTile } from "@/components/hud/StatTile";
import { Heatmap } from "@/components/hud/Heatmap";
import { HabitGrid } from "@/components/hud/HabitGrid";
import { EntryCard } from "@/components/hud/EntryCard";
import { TagText } from "@/components/hud/TagText";
import { addDays, fmtDate, today } from "@/lib/dates";
import {
  entriesOnDate, habitLogs, habitNames, heatmapData, metricDefs, metricSeries, onThisDay, peopleReminders,
  randomMemory, streaks, topPeopleSince, topPlacesSince, totals,
} from "@/lib/repo";
import { computeInsights } from "@/lib/insights";

export const dynamic = "force-dynamic";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ heat?: string }> }) {
  const { heat } = await searchParams;
  const t = today();
  const tot = totals();

  if (tot.entries === 0) {
    return (
      <>
        <PageHeader title="System online" sub="Your diary is empty. Log your first day to bring the HUD to life." />
        <Panel title="First entry" kicker="00">
          <Empty href="/write" cta="Write first entry">
            Write naturally and tag as you go: <span className="text-tok-person">@Ana</span>,{" "}
            <span className="text-tok-place">!Lisbon</span>, <span className="text-tok-tag">#work</span>,{" "}
            <span className="font-mono text-tok-metric">mood:8 sleep:7.5</span>, <span className="font-mono text-tok-habit">[x]meditate</span>.
          </Empty>
        </Panel>
      </>
    );
  }

  const st = streaks();
  const todays = entriesOnDate(t);
  const pinned = metricDefs().filter((m) => m.pinned && m.type !== "text");
  const tiles = pinned.map((m) => {
    const s = metricSeries(m.key, addDays(t, -30));
    const last = s[s.length - 1];
    const prev7 = s.filter((x) => x.date < (last?.date ?? t)).slice(-7);
    const avg7 = prev7.length ? prev7.reduce((a, b) => a + b.value, 0) / prev7.length : null;
    const delta = last && avg7 !== null ? last.value - avg7 : null;
    return { m, last, delta, spark: s.slice(-14).map((x) => x.value) };
  });
  const heatData = heatmapData(addDays(t, -370));
  const otd = onThisDay();
  const memory = otd.length ? null : randomMemory();
  const people = topPeopleSince(addDays(t, -30));
  const places = topPlacesSince(addDays(t, -30));
  const reminders = peopleReminders(4);
  const insights = computeInsights().slice(0, 3);
  const habits = habitNames().slice(0, 6).map((h) => h.name);
  const logs = habitLogs(addDays(t, -20));
  const hour = new Date().getHours();
  const greet = hour < 5 ? "Late night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <>
      <PageHeader
        title={greet}
        sub={<>{fmtDate(t, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · day <span className="font-mono text-neon">{tot.days}</span> of your log</>}
        right={<Link href="/write" className="hud-btn"><PenLine size={14} /> {todays.length ? "Add to today" : "Log today"}</Link>}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <StatTile label="Current streak" value={st.current} unit="days" sub={`longest ${st.longest}`} />
        <StatTile label="Entries" value={tot.entries} sub={`${tot.words.toLocaleString("en-GB")} words`} href="/timeline" />
        {tiles.map(({ m, last, delta, spark }) => (
          <StatTile
            key={m.key}
            label={m.label}
            value={last?.value ?? null}
            unit={m.unit}
            delta={delta}
            deltaGood={delta === null ? undefined : (delta > 0) === !!m.higher_is_better}
            spark={spark}
            href={`/metrics?m=${m.key}`}
            sub={last ? (last.date === t ? "today" : `last ${fmtDate(last.date, { day: "2-digit", month: "short" })}`) : "no data"}
          />
        ))}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title={heat === "mood" ? "Mood · last 12 months" : "Activity · last 12 months"}
          kicker="A1"
          right={
            <div className="flex gap-1 font-mono text-[11px]">
              <Link href="/" className={`px-2 py-0.5 font-cond text-[12px] font-semibold uppercase tracking-wider ${heat !== "mood" ? "bg-neon text-white" : "text-ink-3 hover:text-ink"}`}>activity</Link>
              <Link href="/?heat=mood" className={`px-2 py-0.5 font-cond text-[12px] font-semibold uppercase tracking-wider ${heat === "mood" ? "bg-neon text-white" : "text-ink-3 hover:text-ink"}`}>mood</Link>
            </div>
          }
        >
          <Heatmap data={heatData} mode={heat === "mood" ? "mood" : "count"} />
        </Panel>

        <Panel title="Today" kicker="A2" right={<span className="hud-label">{todays.length} logged</span>}>
          {todays.length ? (
            <div className="space-y-3">
              {todays.map((e) => (
                <div key={e.id} className="group">
                  <TagText body={e.body.length > 280 ? e.body.slice(0, 280) + "…" : e.body} className="text-[15px]" />
                  <Link href={`/write?id=${e.id}`} className="hud-label mt-1 inline-block opacity-60 hover:text-neon group-hover:opacity-100">edit →</Link>
                </div>
              ))}
            </div>
          ) : (
            <Empty href="/write" cta="Log today">Nothing logged yet today.</Empty>
          )}
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Panel title="Insights" kicker="B1" right={<Link href="/insights" className="hud-label hover:text-neon">all →</Link>}>
          {insights.length ? (
            <ul className="space-y-3">
              {insights.map((i) => (
                <li key={i.title} className="border-l-2 border-neon-2/60 pl-3">
                  <div className="text-[15px] font-semibold text-ink">{i.title}</div>
                  <div className="text-sm text-ink-2">{i.detail}</div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-2">Insights appear after ~10 days of logged metrics.</p>
          )}
        </Panel>

        <Panel title="Orbit · 30 days" kicker="B2">
          <div className="hud-label mb-2">People</div>
          <div className="mb-4 flex flex-wrap gap-1.5">
            {people.length ? people.map((p) => (
              <Link key={p.key} href={`/people/${encodeURIComponent(p.key)}`} className="hud-chip">
                <span className="text-tok-person">{p.name}</span><span className="text-ink-3">{p.n}</span>
              </Link>
            )) : <span className="text-sm text-ink-3">No one mentioned.</span>}
          </div>
          <div className="hud-label mb-2">Places</div>
          <div className="flex flex-wrap gap-1.5">
            {places.length ? places.map((p) => (
              <Link key={p.key} href={`/places/${encodeURIComponent(p.key)}`} className="hud-chip">
                <span className="text-tok-place">{p.name}</span><span className="text-ink-3">{p.n}</span>
              </Link>
            )) : <span className="text-sm text-ink-3">No places logged.</span>}
          </div>
          {reminders.length > 0 && (
            <>
              <div className="hud-label mb-2 mt-4 text-warn">Reconnect</div>
              <ul className="space-y-1 text-sm">
                {reminders.map((r) => (
                  <li key={r.key} className="flex items-center gap-2">
                    <Link href={`/people/${encodeURIComponent(r.key)}`} className="text-tok-person hover:underline">{r.name}</Link>
                    <span className="text-ink-3">· {r.since} days ago (usually every ~{r.avgGap})</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>

        <Panel title="Habits · 21 days" kicker="B3" right={<Link href="/metrics#habits" className="hud-label hover:text-neon">more →</Link>}>
          {habits.length ? <HabitGrid logs={logs} names={habits} days={21} cell={12} /> : (
            <p className="text-sm text-ink-2">Track habits with <span className="font-mono text-tok-habit">[x]meditate</span> or <span className="font-mono text-tok-habit">[ ]read</span>.</p>
          )}
        </Panel>
      </div>

      <div className="mt-4">
        <Panel
          title={otd.length ? "On this day" : "Flashback"}
          kicker="C1"
          right={<Flame size={14} className="text-neon-2" />}
        >
          {otd.length ? (
            <div className="grid gap-3 md:grid-cols-2">{otd.map((e) => <EntryCard key={e.id} entry={e} compact />)}</div>
          ) : memory ? (
            <div>
              <div className="hud-label mb-2">a random memory from {fmtDate(memory.date)}</div>
              <EntryCard entry={memory} compact />
            </div>
          ) : (
            <p className="text-sm text-ink-2">Keep writing. Memories from past years will resurface here.</p>
          )}
          <Link href="/timeline" className="hud-label mt-3 inline-flex items-center gap-1 hover:text-neon">timeline <ArrowUpRight size={12} /></Link>
        </Panel>
      </div>
    </>
  );
}
