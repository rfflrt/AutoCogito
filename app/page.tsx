import Link from "next/link";
import { Plus } from "lucide-react";
import { Banner, BannerStat, Empty, PageHeader, Panel } from "@/components/hud/Panel";
import { HabitGrid } from "@/components/hud/HabitGrid";
import { TagText, TokenRow } from "@/components/hud/TagText";
import { entryTokens } from "@/components/hud/EntryCard";
import { Magi } from "@/components/hud/Magi";
import { SyncMonitor, type Strip } from "@/components/hud/SyncMonitor";
import { LimitClock } from "@/components/hud/LimitClock";
import { addDays, fmtDate, parseYmd, today } from "@/lib/dates";
import { entryTime, entryTitle, firstPara } from "@/lib/entryText";
import { entriesOnDate, habitLogs, habitNames, metricDefs, metricSeries, onThisDay, randomMemory, streaks, totals } from "@/lib/repo";
import { computeMagi } from "@/lib/magi";
import { saveSchism } from "@/lib/schism";

export const dynamic = "force-dynamic";

const MONITOR_KEYS = ["mood", "energy", "sleep", "stress"];

export default async function Dashboard() {
  const t = today();
  const tot = totals();

  if (tot.entries === 0) {
    return (
      <>
        <PageHeader crumb="Overview / Daily telemetry" title="Standing by" sub="Your diary is empty. Log your first day and the SCHISM will start judging it." />
        <Panel n={1} title="First entry">
          <Empty href="/write" cta="Write first entry">
            Write naturally and tag as you go: <span className="text-tok-person">@Ana</span>,{" "}
            <span className="text-tok-place">!Lisbon</span>, <span className="text-tok-tag">#work</span>,{" "}
            <span className="text-tok-metric">mood:8 sleep:7.5</span>, <span className="text-tok-habit">[x]meditate</span>.
          </Empty>
        </Panel>
      </>
    );
  }

  const st = streaks();
  const todays = entriesOnDate(t);
  const magi = computeMagi();
  saveSchism(magi); // keep the widget's locked-time verdicts current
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
  const memory = otd[0] ?? randomMemory();
  const habits = habitNames().slice(0, 4).map((h) => h.name);
  const logs = habitLogs(addDays(t, -20));
  const lastSync = todays.length ? entryTime(todays.reduce((a, b) => (a.updated_at > b.updated_at ? a : b)).updated_at) : null;

  return (
    <>
      <PageHeader crumb="Overview / Daily telemetry" title="Dashboard" sub="All systems listening. How are you, really?" />

      <Banner className="mb-6">
        <BannerStat label={<>Daily record / {fmtDate(t, { day: "2-digit", month: "2-digit", year: "numeric" }).replaceAll("/", ".")}</>}
          value={parseYmd(t).toLocaleDateString("en-GB", { weekday: "long" })} className="min-w-[180px]" />
        <BannerStat label="Log streak" value={`${String(st.current).padStart(3, "0")} days`} className="min-w-[160px]" />
        <LimitClock logged={todays.length > 0} />
        <Link href="/write" className="disp ml-auto flex items-center gap-2 border border-sig bg-void px-6 py-3 text-[20px] uppercase text-white hover:bg-[#1a120c]">
          <Plus size={18} /> {todays.length ? "Add to today" : "Log today"}
        </Link>
      </Banner>

      <Magi data={magi} n={1} />

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-5">
          {strips.length ? (
            <SyncMonitor strips={strips} end={t} n={2} />
          ) : (
            <Panel n={2} title="Sync monitor"><p className="text-ink-2">Log mood, energy or sleep for a few days to see your signals here.</p></Panel>
          )}
        </div>

        <div className="min-w-0 space-y-5">
          <Panel n={3} title="Today's entries">
            <div className="sys text-[10px] text-ink-3">
              {String(todays.length).padStart(2, "0")} {todays.length === 1 ? "record" : "records"}{lastSync && <> &nbsp;/&nbsp; Last sync {lastSync}</>}
            </div>
            {todays.length ? (
              <div className="mt-4 divide-y divide-line">
                {todays.map((e) => {
                  const { title, rest } = entryTitle(e.body);
                  return (
                    <div key={e.id} className="py-4 first:pt-0">
                      <Link href={`/write?id=${e.id}`} className="disp block text-[24px] uppercase text-ink hover:text-white">
                        {entryTime(e.created_at)} / {title}
                      </Link>
                      {rest && <TagText body={firstPara(rest)} className="mt-2 text-[13px] text-ink" />}
                      <TokenRow {...entryTokens(e)} className="mt-3 !text-[11px]" />
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty href="/write" cta="Log today">Nothing logged yet today.</Empty>
            )}
            {todays.length > 0 && <Link href={`/calendar?d=${t}`} className="hud-link mt-2 inline-block">Open daily record →</Link>}
          </Panel>

          <Panel n={4} title="Habit compliance" right="Past 21 days">
            {habits.length ? <HabitGrid logs={logs} names={habits} days={21} /> : (
              <p className="text-ink-2">Track habits with <span className="text-tok-habit">[x]meditate</span> or <span className="text-tok-habit">[ ]read</span>.</p>
            )}
          </Panel>
        </div>
      </div>

      {memory && (
        <Panel n={5} title={otd.length ? `On this day — ${memory.date.slice(0, 4)}` : "From the archive"} className="mt-5"
          right={<span>{fmtDate(memory.date, { day: "2-digit", month: "short", year: "numeric" })}</span>}>
          <div className="flex flex-wrap items-center gap-6">
            <TagText body={`“${firstPara(memory.body.trim().replace(/^#\s+.*\n+/, "")).trim()}”`} className="min-w-0 flex-1 text-[14px] text-ink" />
            <Link href={`/calendar?d=${memory.date}`} className="hud-link">Recall →</Link>
          </div>
        </Panel>
      )}
    </>
  );
}
