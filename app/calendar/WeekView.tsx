import Link from "next/link";
import { Panel } from "@/components/hud/Panel";
import { entriesOnDate } from "@/lib/repo";
import { parse } from "@/lib/parser";
import { entryTime, entryTitle } from "@/lib/entryText";
import { addDays, fmtDate, parseYmd, today } from "@/lib/dates";
import { fmtNum, moodTint, pad2 } from "@/components/hud/viz";

/** Monday of the week containing `d`. */
export function weekStart(d: string): string {
  return addDays(d, -((parseYmd(d).getDay() + 6) % 7));
}

const SHOW = ["sleep", "energy", "stress", "steps"];

function dayData(date: string) {
  const entries = entriesOnDate(date);
  const metrics = new Map<string, number[]>();
  const habits = new Map<string, boolean>();
  const people = new Map<string, string>();
  const tags = new Set<string>();
  for (const e of entries) {
    const p = parse(e.body);
    for (const m of p.metrics) if (m.value !== null) metrics.set(m.key, [...(metrics.get(m.key) ?? []), m.value]);
    for (const h of p.habits) habits.set(h.key, (habits.get(h.key) ?? false) || h.done);
    for (const x of e.people) people.set(x.key, x.name);
    for (const t of e.tags) tags.add(t);
  }
  const avg = (xs?: number[]) => (xs?.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  return { date, entries, mood: avg(metrics.get("mood")), metrics: new Map([...metrics].map(([k, v]) => [k, avg(v)!])), habits, people, tags };
}

export function WeekView({ start }: { start: string }) {
  const t = today();
  const days = Array.from({ length: 7 }, (_, i) => dayData(addDays(start, i)));
  const prev = Array.from({ length: 7 }, (_, i) => dayData(addDays(start, i - 7)));
  const moods = days.map((d) => d.mood).filter((m): m is number => m !== null);
  const prevMoods = prev.map((d) => d.mood).filter((m): m is number => m !== null);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const avgMood = avg(moods), prevMood = avg(prevMoods);
  const habitDone = days.flatMap((d) => [...d.habits.values()]);
  const people = new Map(days.flatMap((d) => [...d.people]));
  const tagCount = new Map<string, number>();
  for (const d of days) for (const tg of d.tags) tagCount.set(tg, (tagCount.get(tg) ?? 0) + 1);
  const end = addDays(start, 6);

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center gap-6">
        <h2 className="disp text-[34px] uppercase text-ink">
          {fmtDate(start, { day: "numeric", month: "short" })} — {fmtDate(end, { day: "numeric", month: "short", year: "numeric" })}
        </h2>
        <nav className="sys ml-auto flex gap-8 text-[11px]">
          <Link href={`/calendar?view=week&w=${addDays(start, -7)}`} className="hud-link">← Prev week</Link>
          <Link href={`/calendar?view=week&w=${weekStart(t)}`} className="hud-link">This week</Link>
          <Link href={`/calendar?view=week&w=${addDays(start, 7)}`} className="hud-link">Next week →</Link>
        </nav>
      </div>

      <div className="grid grid-cols-7 gap-2">
        {days.map((d) => {
          const isToday = d.date === t;
          const future = d.date > t;
          return (
            <section key={d.date} className={`flex min-h-[460px] min-w-0 flex-col p-3 ${isToday ? "glass" : "bg-panel"}`}>
              <header className="flex items-baseline justify-between">
                <span className="sys text-[10px] text-ink-2">{parseYmd(d.date).toLocaleDateString("en-GB", { weekday: "short" })}</span>
                <Link href={`/calendar?d=${d.date}`} className={`num text-[24px] hover:underline ${isToday ? "text-white" : future ? "text-ink-3" : "text-ink"}`}>{pad2(parseYmd(d.date).getDate())}</Link>
              </header>

              <div className="mt-3 flex h-16 flex-col items-center justify-center" style={{ background: d.mood !== null ? moodTint(d.mood) : "var(--color-panel-2)" }}>
                <span className="num text-[30px] text-ink">{d.mood === null ? "—" : fmtNum(d.mood)}</span>
                <span className="sys text-[8px] text-ink-2">Mood</span>
              </div>

              <dl className="mt-3 space-y-0.5 text-[11px]">
                {SHOW.filter((k) => d.metrics.has(k)).map((k) => (
                  <div key={k} className="flex justify-between gap-1"><dt className="truncate uppercase text-ink-3">{k}</dt><dd className="tabular-nums text-data">{fmtNum(d.metrics.get(k))}</dd></div>
                ))}
              </dl>

              {d.habits.size > 0 && (
                <ul className="mt-3 space-y-0.5 border-t border-line pt-2 text-[11px]">
                  {[...d.habits].map(([h, done]) => (
                    <li key={h} className={`truncate ${done ? "text-data" : "text-ink-3"}`}>[{done ? "x" : " "}] {h}</li>
                  ))}
                </ul>
              )}

              <ul className="mt-3 space-y-2 border-t border-line pt-2">
                {d.entries.map((e) => (
                  <li key={e.id}>
                    <Link href={`/write?id=${e.id}`} className="block hover:underline">
                      <span className="sys block text-[9px] text-ink-3">{entryTime(e.created_at)}</span>
                      <span className="disp block text-[15px] leading-tight text-ink">{entryTitle(e.body).title}</span>
                    </Link>
                  </li>
                ))}
              </ul>

              {!future && (
                <Link href={`/write?date=${d.date}`} className="hud-link mt-auto pt-3 text-center">{d.entries.length ? "+ Add" : "+ Log day"}</Link>
              )}
            </section>
          );
        })}
      </div>

      <Panel n={1} title="Week summary" className="mt-5">
        <div className="grid gap-6 md:grid-cols-4">
          <Stat k="Avg mood" v={fmtNum(avgMood)}
            sub={avgMood !== null && prevMood !== null ? `${avgMood >= prevMood ? "↑" : "↓"} ${Math.abs(avgMood - prevMood).toFixed(1)} vs last week` : undefined} />
          <Stat k="Days logged" v={`${days.filter((d) => d.entries.length).length} / ${days.filter((d) => d.date <= t).length}`}
            sub={`${days.reduce((a, d) => a + d.entries.length, 0)} entries`} />
          <Stat k="Habits done" v={habitDone.length ? `${Math.round((habitDone.filter(Boolean).length / habitDone.length) * 100)}%` : "—"}
            sub={habitDone.length ? `${habitDone.filter(Boolean).length} of ${habitDone.length} logged` : undefined} />
          <div>
            <div className="sys text-[9px] text-ink-3">People + topics</div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px]">
              {[...people].map(([k, n]) => <Link key={k} href={`/people/${encodeURIComponent(k)}`} className="text-tok-person hover:underline">@{n.replace(/\s+/g, "-").toLowerCase()}</Link>)}
              {[...tagCount].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([tg]) => <Link key={tg} href={`/timeline?tag=${encodeURIComponent(tg)}`} className="text-tok-tag hover:underline">#{tg}</Link>)}
              {!people.size && !tagCount.size && <span className="text-ink-3">—</span>}
            </div>
          </div>
        </div>
      </Panel>
    </>
  );
}

function Stat({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div>
      <div className="sys text-[9px] text-ink-3">{k}</div>
      <div className="num mt-1 text-[34px] text-data">{v}</div>
      {sub && <div className="sys mt-1 text-[9px] text-ink-2">{sub}</div>}
    </div>
  );
}
