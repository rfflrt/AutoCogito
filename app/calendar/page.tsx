import Link from "next/link";
import { Empty, PageHeader, Panel } from "@/components/hud/Panel";
import { TagText } from "@/components/hud/TagText";
import { entriesOnDate, heatmapData } from "@/lib/repo";
import { parse } from "@/lib/parser";
import { entryTime, entryTitle, firstPara } from "@/lib/entryText";
import { MONTHS, pad, parseYmd, today } from "@/lib/dates";
import { fmtNum, moodTint, pad2 } from "@/components/hud/viz";
import { WeekView, weekStart } from "./WeekView";

export const dynamic = "force-dynamic";

const FULL_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS_PL = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ m?: string; d?: string; view?: string; w?: string }> }) {
  const sp = await searchParams;
  const t = today();
  const isDate = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const toggle = (week: boolean) => (
    <nav className="mt-5 flex gap-1" aria-label="Calendar view">
      <Link href={`/calendar${sp.d ? `?d=${sp.d}` : ""}`} className={`sys px-3 py-1 text-[10px] ${week ? "text-sig hover:text-ink" : "glass text-white"}`}>Month</Link>
      <Link href={`/calendar?view=week&w=${weekStart(isDate(sp.d) ? sp.d! : isDate(sp.w) ? sp.w! : t)}`} className={`sys px-3 py-1 text-[10px] ${week ? "glass text-white" : "text-sig hover:text-ink"}`}>Week</Link>
    </nav>
  );
  if (sp.view === "week") {
    return (
      <>
        <PageHeader crumb="Archive / Temporal matrix" title="Calendar" sub="Seven days, side by side." right={toggle(true)} />
        <WeekView start={weekStart(isDate(sp.w) ? sp.w! : t)} />
      </>
    );
  }
  const selected = sp.d && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : t;
  const month = sp.m && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : selected.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const daysInMonth = new Date(y, m, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const cells = Math.ceil((lead + daysInMonth) / 7) * 7;
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
  const next = m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`;
  const heat = heatmapData(`${prev}-01`);
  const data = new Map(heat.filter((d) => d.date.startsWith(month)).map((d) => [d.date, d]));
  const prevMoods = heat.filter((d) => d.date.startsWith(prev) && d.mood !== null).map((d) => d.mood!);

  // month summary
  const inMonth = [...data.values()];
  const moods = inMonth.filter((d) => d.mood !== null).map((d) => d.mood!);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const avgMood = avg(moods);
  const prevAvg = avg(prevMoods);
  const elapsed = month === t.slice(0, 7) ? Number(t.slice(8)) : month < t.slice(0, 7) ? daysInMonth : 0;
  const entriesN = inMonth.reduce((a, d) => a + d.n, 0);
  const byWd = new Map<number, number[]>();
  for (const d of inMonth) if (d.mood !== null) {
    const w = parseYmd(d.date).getDay();
    byWd.set(w, [...(byWd.get(w) ?? []), d.mood]);
  }
  const bestWd = [...byWd].filter(([, xs]) => xs.length >= 2).sort((a, b) => avg(b[1])! - avg(a[1])!)[0];

  // selected day
  const dayEntries = entriesOnDate(selected);
  const metrics = new Map<string, number>();
  const habits: { key: string; done: boolean }[] = [];
  for (const e of dayEntries) {
    const p = parse(e.body);
    for (const x of p.metrics) if (x.value !== null) metrics.set(x.key, x.value);
    habits.push(...p.habits);
  }
  const lead0 = dayEntries[0];
  const selMood = metrics.get("mood") ?? null;

  return (
    <>
      <PageHeader crumb="Archive / Temporal matrix" title="Calendar" sub="A month of small signals. A pattern begins to emerge." right={toggle(false)} />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          <div className="mb-5 flex flex-wrap items-center gap-6">
            <h2 className="disp text-[34px] uppercase text-ink">{FULL_MONTHS[m - 1]} {y}</h2>
            <nav className="sys ml-auto flex gap-8 text-[11px]">
              <Link href={`/calendar?m=${prev}&d=${selected}`} className="hud-link">← {MONTHS[(m + 10) % 12]}</Link>
              <Link href={`/calendar?d=${t}`} className="hud-link">Today</Link>
              <Link href={`/calendar?m=${next}&d=${selected}`} className="hud-link">{MONTHS[m % 12]} →</Link>
            </nav>
          </div>
          <div className="grid grid-cols-7 gap-2">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="sys pb-1 text-[10px] text-ink-3">{d}</div>)}
            {Array.from({ length: cells }, (_, i) => {
              const day = i - lead + 1;
              if (day < 1 || day > daysInMonth) return <div key={i} className="aspect-[1.08] bg-panel" />;
              const date = `${month}-${pad(day)}`;
              const v = data.get(date);
              const isSel = date === selected;
              const future = date > t;
              const style: React.CSSProperties =
                isSel ? {} : v?.mood != null ? { background: moodTint(v.mood) } : { background: "var(--color-panel)" };
              return (
                <Link
                  key={date}
                  href={`/calendar?m=${month}&d=${date}`}
                  aria-current={isSel ? "date" : undefined}
                  className={`flex aspect-[1.08] flex-col p-2.5 transition-[filter] hover:brightness-125 ${isSel ? "glass" : ""}`}
                  style={style}
                >
                  <span className={`num text-[24px] ${isSel ? "text-white" : future ? "text-ink-3" : "text-ink"}`}>{pad2(day)}</span>
                  {!future && (
                    <>
                      <span className={`mt-auto text-[11px] ${isSel ? "text-white" : "text-ink"}`}>
                        {v ? (v.mood !== null ? `M ${v.mood.toFixed(1)}` : "M —") : "—"}
                      </span>
                      <span className={`sys text-[9px] ${isSel ? "text-white/80" : "text-ink-3"}`}>
                        {v ? `${pad2(v.n)} ${v.n === 1 ? "log" : "logs"}` : "No log"}
                      </span>
                    </>
                  )}
                </Link>
              );
            })}
          </div>
          <div className="sys mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-[9px] text-ink-3">
            <span>Mood scale</span>
            <Swatch bg={moodTint(2)} label="1–3 low" />
            <Swatch bg={moodTint(5.5)} label="4–6 steady" />
            <Swatch bg={moodTint(9)} label="7–10 high" />
            <Swatch bg="var(--color-panel)" label="No data" />
          </div>
        </div>

        <div className="min-w-0 space-y-5">
          <Panel title={<>Selected / {parseYmd(selected).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).toUpperCase()}</>}>
            {lead0 ? (
              <>
                <div className="flex items-baseline gap-6 py-2">
                  <span className="num text-[64px] text-data">{selMood === null ? "—" : pad2(selMood)}</span>
                  <span className="sys text-[10px] text-ink-2">Mood / 10</span>
                </div>
                <h3 className="disp mt-3 text-[26px] text-ink">{entryTitle(lead0.body).title}</h3>
                <div className="mt-2 text-[13px] text-ink">{entryTime(lead0.created_at)}</div>
                <TagText body={firstPara(entryTitle(lead0.body).rest)} className="text-[13px] text-ink" />
                {dayEntries.length > 1 && <div className="sys mt-2 text-[10px] text-ink-3">+ {dayEntries.length - 1} more record{dayEntries.length > 2 ? "s" : ""}</div>}
                <dl className="mt-5 grid grid-cols-[80px_1fr] gap-y-0.5 border-t border-line pt-4 text-[12px]">
                  {[...metrics].filter(([k]) => k !== "mood").slice(0, 5).map(([k, v]) => (
                    <div key={k} className="contents"><dt className="uppercase text-ink">{k}</dt><dd className="text-data">{fmtNum(v)}</dd></div>
                  ))}
                  {habits.length > 0 && <><dt className="text-ink">HABITS</dt><dd className="text-data">{habits.filter((h) => h.done).length} / {habits.length}</dd></>}
                </dl>
                <div className="mt-6 flex gap-6">
                  <Link href={`/timeline?from=${selected}&to=${selected}`} className="hud-link">Open day →</Link>
                  <Link href={`/write?date=${selected}`} className="hud-link">+ Add record</Link>
                </div>
              </>
            ) : (
              <Empty href={selected <= t ? `/write?date=${selected}` : undefined} cta="Log this day">No record for this day.</Empty>
            )}
          </Panel>

          <Panel title="Month summary">
            <div className="flex items-baseline gap-6 py-2">
              <span className="num text-[48px] text-data">{fmtNum(avgMood)}</span>
              <span className="sys text-[10px] leading-relaxed text-ink-2">
                Avg mood<br />
                {avgMood !== null && prevAvg !== null && <>{avgMood >= prevAvg ? "↑" : "↓"} {Math.abs(avgMood - prevAvg).toFixed(1)} vs {MONTHS[(m + 10) % 12]}</>}
              </span>
            </div>
            <div className="sys mt-4 grid grid-cols-[auto_auto_1fr] gap-x-3 text-[10px] leading-relaxed text-ink">
              <span>{data.size} days logged</span><span className="text-ink-3">/</span><span>{elapsed} elapsed</span>
              <span>{entriesN} entries</span><span className="text-ink-3">/</span><span>{elapsed ? Math.round((data.size / elapsed) * 100) : 0}% coverage</span>
            </div>
            {bestWd && <p className="mt-5 text-[12px] text-ink-2">Most present on {DAYS_PL[bestWd[0]]}.</p>}
          </Panel>
        </div>
      </div>
    </>
  );
}

function Swatch({ bg, label }: { bg: string; label: string }) {
  return <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5" style={{ background: bg }} />{label}</span>;
}

