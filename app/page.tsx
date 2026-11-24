import Link from "next/link";
import { PenLine } from "lucide-react";
import { Empty, PageHeader, Panel } from "@/components/hud/Panel";
import { HabitGrid } from "@/components/hud/HabitGrid";
import { EntryCard } from "@/components/hud/EntryCard";
import { TagText } from "@/components/hud/TagText";
import { Magi } from "@/components/hud/Magi";
import { SyncMonitor, type Strip } from "@/components/hud/SyncMonitor";
import { LimitClock } from "@/components/hud/LimitClock";
import { addDays, fmtDate, today } from "@/lib/dates";
import { entriesOnDate, habitLogs, habitNames, metricDefs, metricSeries, onThisDay, randomMemory, streaks, totals } from "@/lib/repo";
import { computeMagi } from "@/lib/magi";

export const dynamic = "force-dynamic";

const MONITOR_KEYS = ["mood", "energy", "sleep", "stress"];

export default async function Dashboard() {
  const t = today();
  const tot = totals();

  if (tot.entries === 0) {
    return (
      <>
        <PageHeader title="Standing by" sub="Your diary is empty. Log your first day and the MAGI will start judging it." />
        <Panel title="First entry">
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
  const magi = computeMagi();
  const defs = new Map(metricDefs().map((d) => [d.key, d]));
  const strips: Strip[] = MONITOR_KEYS.filter((k) => defs.has(k))
    .map((k) => {
      const d = defs.get(k)!;
      return {
        key: k, label: d.label, unit: d.unit,
        domain: d.min !== null && d.max !== null && d.type === "rating" ? [d.min, d.max] as [number, number] : null,
        data: metricSeries(k, addDays(t, -180)),
      };
    })
    .filter((s) => s.data.length > 1);
  const otd = onThisDay();
  const memory = otd.length ? null : randomMemory();
  const habits = habitNames().slice(0, 6).map((h) => h.name);
  const logs = habitLogs(addDays(t, -20));

  return (
    <>
      <PageHeader
        title={fmtDate(t, { weekday: "long", day: "numeric", month: "long" })}
        sub={<>Day {tot.days} of your log. {st.current > 1 ? `${st.current}-day streak, longest ${st.longest}.` : st.current === 1 ? "Logged today." : "Nothing logged today yet."}</>}
        right={<>
          <LimitClock logged={todays.length > 0} />
          <Link href="/write" className="hud-btn self-stretch"><PenLine size={16} /> {todays.length ? "Add to today" : "Log today"}</Link>
        </>}
      />

      <Magi data={magi} />

      <div className="mt-10">
        {strips.length ? (
          <SyncMonitor strips={strips} end={t} />
        ) : (
          <Panel title="Sync monitor"><p className="text-ink-2">Log mood, energy or sleep for a few days to see your signals here.</p></Panel>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Panel title="Today" className="lg:col-span-2" right={<span className="text-sm text-ink-3">{todays.length} {todays.length === 1 ? "entry" : "entries"}</span>}>
          {todays.length ? (
            <div className="space-y-5">
              {todays.map((e) => (
                <div key={e.id}>
                  <TagText body={e.body} className="text-[17px]" />
                  <Link href={`/write?id=${e.id}`} className="sys mt-2 inline-block text-sm text-neon hover:underline">Edit entry</Link>
                </div>
              ))}
            </div>
          ) : (
            <Empty href="/write" cta="Log today">Nothing logged yet today.</Empty>
          )}
        </Panel>

        <div className="space-y-6">
          <Panel title="Habits, last 3 weeks" right={<Link href="/metrics#habits" className="sys text-sm text-neon hover:underline">Details</Link>}>
            {habits.length ? <HabitGrid logs={logs} names={habits} days={21} cell={12} /> : (
              <p className="text-ink-2">Track habits with <span className="font-mono text-tok-habit">[x]meditate</span> or <span className="font-mono text-tok-habit">[ ]read</span>.</p>
            )}
          </Panel>
          <Panel title={otd.length ? "On this day" : "From the archive"}>
            {otd.length ? (
              <div className="space-y-3">{otd.map((e) => <EntryCard key={e.id} entry={e} compact />)}</div>
            ) : memory ? (
              <div>
                <p className="mb-2 text-sm text-ink-3">{fmtDate(memory.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
                <TagText body={memory.body.split(/\n\s*\n/)[0]} className="text-[15px] text-ink-2" />
                <Link href={`/calendar?d=${memory.date}`} className="sys mt-2 inline-block text-sm text-neon hover:underline">Open that day</Link>
              </div>
            ) : (
              <p className="text-ink-2">Keep writing. Old entries resurface here.</p>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
