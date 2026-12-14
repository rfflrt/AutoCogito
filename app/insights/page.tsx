import Link from "next/link";
import { Banner, BannerStat, Empty, Meter, PageHeader, Panel } from "@/components/hud/Panel";
import { Columns } from "@/components/hud/Columns";
import { computeInsights, insightExtras, insightPanels } from "@/lib/insights";
import { entriesOnDate } from "@/lib/repo";
import { entryTitle } from "@/lib/entryText";
import { fmtDate } from "@/lib/dates";
import { fmtNum } from "@/components/hud/viz";
import { How, Section, Takeaway, WEEKDAYS, What, pct, rWords, signed } from "./Explain";

export const dynamic = "force-dynamic";

const WINDOW = 90;
const KIND_CLS: Record<string, string> = { person: "text-tok-person", place: "text-tok-place", tag: "text-tok-tag" };
const SIGIL: Record<string, string> = { person: "@", place: "!", tag: "#" };
const slug = (s: string) => s.replace(/\s+/g, "-").toLowerCase();
const habitName = (s: string) => s.replace(/[-_]/g, " ");
const strengthWord = (s: number) => (s > 0.5 ? "Strong" : s > 0.3 ? "Moderate" : "Weak");

/** Correlation cell: green for moving together, orange for moving apart, brightness = strength. */
function cell(r: number | null): React.CSSProperties {
  if (r === null) return { background: "var(--color-panel-2)" };
  const a = Math.min(0.85, Math.abs(r) * 0.95);
  return { background: r >= 0 ? `rgb(197 224 155 / ${a})` : `rgb(255 106 61 / ${a})`, color: Math.abs(r) > 0.45 ? "#0b100c" : "var(--color-ink)" };
}

export default async function InsightsPage() {
  const d = insightPanels(WINDOW);
  const enough = d.base !== null && (d.sleepPts.length >= 5 || d.lagged.length || d.habits.length || d.social.length);

  return (
    <>
      <PageHeader crumb="Analysis / Pattern recognition" title="Insights"
        sub="What tends to go along with your better and worse days, found in your own entries. These are associations, not instructions. Your life is not a formula." />
      {!enough ? (
        <Empty href="/write" cta="Log a day">
          Not enough data yet. Insights need about 10 days with a <code className="text-tok-metric">mood:</code> value, ideally with
          other metrics too (like <code className="text-tok-metric">sleep:7h</code>), habits, people and tags.
        </Empty>
      ) : <Insights d={d} />}
    </>
  );
}

function Insights({ d }: { d: ReturnType<typeof insightPanels> }) {
  const x = insightExtras(WINDOW);
  const log = computeInsights();
  const base = d.base!;
  const moodDays = x.distribution?.n ?? 0;

  return (
    <>
      <Banner className="mb-6">
        <BannerStat label="Your baseline mood" value={fmtNum(base)} />
        <BannerStat label="Days with mood" value={moodDays} />
        <BannerStat label="Window" value={`${d.days} days`} big={false} />
        <span className="sys ml-auto max-w-sm text-[12px] leading-relaxed text-ink">
          Everything is compared with your baseline: your average mood over the last {d.days} days you logged.
        </span>
      </Banner>

      <Guide base={base} />

      <Section n="01" title="What stands out" intro="The strongest patterns found across all your history, written as sentences. Start here; the sections below show the detail behind them.">
        <Headlines log={log} />
      </Section>

      <Section n="02" title="Your mood at a glance" intro="How your mood is spread out, how it moves through the week, and whether things have been changing lately.">
        <div className="grid gap-5 lg:grid-cols-3">
          <Distribution x={x} />
          <Weekday d={d} />
          <Momentum x={x} />
        </div>
      </Section>

      <Section n="03" title="What goes with better days" intro={<>Things you log, compared with your mood. A <span className="text-data">green +</span> means mood tends to be higher when it’s present; an <span className="text-sig">orange −</span> means lower. Numbers are mood points on your 1–10 scale.</>}>
        <div className="grid gap-5 lg:grid-cols-2">
          <Sleep d={d} />
          <Yesterday d={d} />
        </div>
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <Habits d={d} />
          <Social d={d} />
        </div>
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <Topics x={x} />
          <Battery x={x} />
        </div>
      </Section>

      <Section n="04" title="Highs and lows" intro="Your best and worst days, what they had in common, and how much you write when you feel good or bad.">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Extremes x={x} />
          <Writing x={x} />
        </div>
      </Section>

      <Section n="05" title="How everything connects" intro="The raw material: every metric against every other, when your habits happen, and the full list of patterns found.">
        <Matrix x={x} />
        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
          <HabitWeek x={x} />
          <PatternLog log={log} />
        </div>
      </Section>

      <h2 className="title-card mt-14 text-[30px] text-sig">Signal ≠ cause</h2>
      <p className="mt-3 max-w-3xl text-[14px] leading-relaxed text-ink-2">
        These are observational associations, not predictions or medical advice. If you see friends on weekends and weekends are relaxed,
        friends and good moods will line up even if one doesn’t cause the other. Small samples, missing days and context can change the picture.
        Click through to the underlying entries before drawing conclusions.
      </p>
    </>
  );
}

/* ================================================================ guide */

function Guide({ base }: { base: number }) {
  const terms: [string, React.ReactNode][] = [
    ["Baseline", <>Your average mood over the window, currently <b className="text-data">{fmtNum(base)}</b>. “+0.8” means 0.8 points above it.</>],
    ["Points", <>Differences are in mood points on your 1–10 scale. Under about ±0.3 is usually noise; ±1 or more is a big difference.</>],
    ["r (correlation)", <>How closely two things rise and fall together, from −1 to +1. Around ±0.1 is nothing, ±0.3 moderate, ±0.5 strong. Positive: they go up together. Negative: one goes up as the other goes down.</>],
    ["Days (n)", <>How many days a number is based on. Fewer than ~10 days is closer to an anecdote than a pattern.</>],
  ];
  return (
    <details className="hud-panel group mb-10" open>
      <summary className="hud-head cursor-pointer list-none">
        <span className="hud-tab">How to read this page</span>
        <span className="sys ml-auto text-[12px] text-ink-3"><span className="group-open:hidden">Show</span><span className="hidden group-open:inline">Hide</span></span>
      </summary>
      <div className="grid gap-x-8 gap-y-4 p-4 md:grid-cols-2 xl:grid-cols-4">
        {terms.map(([k, v]) => (
          <div key={k}>
            <div className="sys mb-1 text-[12px] text-sig">{k}</div>
            <p className="text-[14px] leading-relaxed text-ink-2">{v}</p>
          </div>
        ))}
      </div>
      <p className="border-t border-line px-4 py-3 text-[13px] text-ink-3">
        Most panels use the last {WINDOW} days you logged. “What stands out” and the pattern log use all your history. Momentum compares the last 30 days with the 30 before.
      </p>
    </details>
  );
}

/* ================================================================ 01 */

type Log = ReturnType<typeof computeInsights>;

function Headlines({ log }: { log: Log }) {
  if (!log.length) return <p className="text-[14px] text-ink-3">No clear patterns yet. Keep logging mood alongside other things and they’ll show up here.</p>;
  const top = log.slice(0, 4);
  return (
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
      {top.map((i) => {
        const up = i.direction === "up";
        return (
          <div key={i.kind + i.title} className={`hud-panel border-t-2 p-4 ${up ? "!border-t-data" : "!border-t-sig"}`}>
            <div className={`sys text-[12px] ${up ? "text-data" : "text-sig"}`}>{up ? "▲" : "▼"} {i.title}</div>
            <p className="mt-2 min-h-[54px] text-[15px] leading-relaxed text-ink">{i.detail}</p>
            <div className="mt-3"><Meter value={i.strength} color={up ? "var(--color-data)" : "var(--color-sig)"} /></div>
            <div className="sys mt-1.5 text-[11px] text-ink-3">{strengthWord(i.strength)} · based on {i.n} days</div>
          </div>
        );
      })}
    </div>
  );
}

/* ================================================================ 02 */

type X = ReturnType<typeof insightExtras>;
type D = ReturnType<typeof insightPanels>;

function Distribution({ x }: { x: X }) {
  const dist = x.distribution;
  const maxBin = Math.max(1, ...(dist?.bins ?? [1]));
  return (
    <Panel n={1} title="Mood distribution" right={dist ? `${dist.n} days` : undefined}>
      <What>How many days landed on each mood score.</What>
      {dist ? (
        <>
          <div className="flex h-[130px] items-end gap-1.5">
            {dist.bins.map((b, i) => (
              <div key={i} className="flex flex-1 flex-col items-center justify-end">
                <span className="mb-1 text-[11px] text-ink-3">{b || ""}</span>
                <span className="w-full" style={{ height: `${(b / maxBin) * 95}px`, minHeight: b ? 3 : 1, background: !b ? "var(--color-line)" : i + 1 <= 4 ? "var(--color-sig)" : i + 1 >= 7 ? "var(--color-data)" : "var(--color-data-dim)" }} />
                <span className="sys mt-2 text-[11px] text-ink-3">{i + 1}</span>
              </div>
            ))}
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3">
            <Stat k="Good days (7+)" v={pct(dist.good)} />
            <Stat k="Low days (≤4)" v={pct(dist.low)} warn={dist.low > 0.2} />
            <Stat k="Average" v={fmtNum(dist.mean)} />
            <Stat k="Ups and downs (sd)" v={fmtNum(dist.sd)} />
          </dl>
          <Takeaway tone={dist.low > 0.2 ? "sig" : "data"}>
            {pct(dist.good)} of days were good and {pct(dist.low)} were low.{" "}
            {dist.sd < 1 ? "Your mood is quite steady from day to day." : dist.sd < 1.8 ? "Your mood moves around a fair amount." : "Your mood swings a lot from day to day."}
          </Takeaway>
          <How>“Ups and downs” is the standard deviation: on a typical day your mood sits about this many points away from your average.</How>
        </>
      ) : <p className="text-[14px] text-ink-3">No mood logged in this window.</p>}
    </Panel>
  );
}

function Weekday({ d }: { d: D }) {
  const vals = d.weekday.map((w, i) => ({ i, v: w.value })).filter((w): w is { i: number; v: number } => w.v !== null);
  const best = vals.reduce((a, b) => (b.v > a.v ? b : a), vals[0]);
  const worst = vals.reduce((a, b) => (b.v < a.v ? b : a), vals[0]);
  return (
    <Panel n={2} title="Weekday rhythm" right="avg mood">
      <What>Your average mood on each day of the week. The best day is lit orange.</What>
      <Columns data={d.weekday} highlight={best?.i} height={120} barMax={28} />
      {best && worst && best.i !== worst.i && (
        <Takeaway tone={best.v - worst.v < 0.3 ? "quiet" : "data"}>
          {best.v - worst.v < 0.3
            ? "Your mood is about the same whichever day of the week it is."
            : <>{WEEKDAYS[best.i]} are your best ({fmtNum(best.v)}) and {WEEKDAYS[worst.i]} your lowest ({fmtNum(worst.v)}), a gap of {fmtNum(best.v - worst.v)} points.</>}
        </Takeaway>
      )}
      <How>The bars start just below your lowest day, not at zero, so small differences are visible. Check the numbers above each bar before reading too much into the heights.</How>
    </Panel>
  );
}

function Momentum({ x }: { x: X }) {
  const rows = x.momentum.slice(0, 7);
  const moving = rows.filter((m) => Math.abs(m.effect) >= 0.25);
  const better = moving.filter((m) => (m.delta > 0) === m.higher).map((m) => m.label.toLowerCase());
  const worse = moving.filter((m) => (m.delta > 0) !== m.higher).map((m) => m.label.toLowerCase());
  return (
    <Panel n={3} title="Momentum" right="30d vs prior 30d">
      <What>Each metric’s average over the last 30 days, compared with the 30 days before.</What>
      {rows.length ? (
        <>
          <ul className="space-y-2.5">
            {rows.map((m) => {
              const meaningful = Math.abs(m.effect) >= 0.25;
              const good = (m.delta > 0) === m.higher;
              const cls = !meaningful ? "text-ink-2" : good ? "text-data" : "text-sig";
              const u = m.unit === "h" ? "h" : "";
              return (
                <li key={m.key} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-3 text-[14px]">
                  <Link href={`/metrics?m=${m.key}`} className="truncate text-ink hover:underline">{m.label}</Link>
                  <span className="tabular-nums text-ink-3">{fmtNum(m.prev)}{u} → {fmtNum(m.recent)}{u}</span>
                  <span className={`w-14 text-right tabular-nums ${cls}`}>{!meaningful ? "≈" : m.delta > 0 ? "▲" : "▼"} {fmtNum(Math.abs(m.delta))}</span>
                </li>
              );
            })}
          </ul>
          <Takeaway tone={worse.length > better.length ? "sig" : moving.length ? "data" : "quiet"}>
            {!moving.length ? "Nothing has changed much lately."
              : <>{better.length ? <>Improving: {better.join(", ")}. </> : null}{worse.length ? <>Slipping: {worse.join(", ")}.</> : null}</>}
          </Takeaway>
          <How>
            <span className="text-data">Green</span> means a change in the direction that’s better for you, <span className="text-sig">orange</span> worse
            (set “higher is better” per metric in Settings). “≈” means the change is small compared with how much the metric normally varies.
          </How>
        </>
      ) : <p className="text-[14px] text-ink-3">Needs about two months of data.</p>}
    </Panel>
  );
}

/* ================================================================ 03 */

function Sleep({ d }: { d: D }) {
  const r = d.sleepR;
  return (
    <Panel n={4} title="Sleep → next-day mood" right={`${d.sleepPts.length} nights`}>
      <What>Each dot is one night: hours slept (across) against your mood the following day (up). The orange line is the overall trend.</What>
      {d.sleepPts.length >= 3 ? <Scatter pts={d.sleepPts} /> : <p className="text-[14px] text-ink-3">Log sleep and mood on consecutive days to see this.</p>}
      {r !== null && (
        <Takeaway tone={Math.abs(r) < 0.1 ? "quiet" : r > 0 ? "data" : "sig"}>
          {Math.abs(r) < 0.1
            ? "So far, how long you sleep doesn’t seem to predict how you feel the next day."
            : <>There’s {rWords(r)} (r {signed(r, 2)}): after {r > 0 ? "longer" : "shorter"} nights you tend to feel better the next day.</>}
        </Takeaway>
      )}
      <How>r is the correlation between hours slept and the next day’s mood. A rising line means more sleep goes with better mood. Dots far from the line are days where something else mattered more.</How>
    </Panel>
  );
}

function Yesterday({ d }: { d: D }) {
  const maxLag = Math.max(0.1, ...d.lagged.map((l) => Math.abs(l.diff)));
  const top = d.lagged[0];
  return (
    <Panel n={5} title="Yesterday → today">
      <What>Does a high value one day change how you feel the <i>next</i> day? Each bar compares your mood after an above-usual day with your mood after a normal or below-usual one.</What>
      {d.lagged.length ? (
        <>
          <ul className="space-y-3.5">
            {d.lagged.map((l) => {
              const pos = l.diff >= 0;
              return (
                <li key={l.label} className="grid grid-cols-[210px_minmax(0,1fr)_60px] items-center gap-4 text-[14px]">
                  <span className="truncate text-ink">{l.label} <span className="text-ink-3">above {l.cut}</span></span>
                  <span className="h-4 border-l border-line-strong pl-3">
                    <span className="block h-full" style={{ width: `${(Math.abs(l.diff) / maxLag) * 100}%`, background: pos ? "var(--color-data)" : "var(--color-sig)" }} />
                  </span>
                  <span className={`text-right tabular-nums ${pos ? "text-data" : "text-sig"}`}>{signed(l.diff)}</span>
                </li>
              );
            })}
          </ul>
          {top && Math.abs(top.diff) >= 0.3 && (
            <Takeaway tone={top.diff >= 0 ? "data" : "sig"}>
              Biggest effect: the day after {top.label.toLowerCase()} is above {top.cut}, your mood is {fmtNum(Math.abs(top.diff))} points {top.diff >= 0 ? "higher" : "lower"}.
            </Takeaway>
          )}
          <How>“Above X” uses each metric’s median (your middle value) as the cut-off. The number is next-day mood after days above it, minus next-day mood after days at or below it.</How>
        </>
      ) : <p className="text-[14px] text-ink-3">Not enough consecutive days yet.</p>}
    </Panel>
  );
}

function Habits({ d }: { d: D }) {
  const ranked = d.habits.filter((h) => h.done !== null && h.missed !== null).map((h) => ({ ...h, diff: h.done! - h.missed! })).sort((a, b) => b.diff - a.diff);
  const top = ranked[0];
  return (
    <Panel n={6} title="Habits vs mood" right="avg mood">
      <What>Your average mood on days you did each habit, against days you logged it as missed with <code className="text-tok-habit">[ ]</code>.</What>
      {d.habits.length ? (
        <>
          <div className="sys grid grid-cols-[minmax(0,1fr)_64px_64px_64px] gap-2 text-[11px] text-ink-3">
            <span /><span className="text-center">Done</span><span className="text-center">Missed</span><span className="text-right">Gap</span>
          </div>
          {d.habits.map((h) => {
            const diff = h.done !== null && h.missed !== null ? h.done - h.missed : null;
            return (
              <div key={h.name} className="grid grid-cols-[minmax(0,1fr)_64px_64px_64px] items-center gap-2 border-b border-line py-2.5 last:border-0">
                <span className="truncate text-[15px] capitalize text-ink">{habitName(h.name)} <span className="text-[12px] normal-case text-ink-3">· {h.n}d</span></span>
                <span className="num text-center text-[22px] text-data">{fmtNum(h.done)}</span>
                <span className="num text-center text-[22px] text-ink-2">{fmtNum(h.missed)}</span>
                <span className={`text-right tabular-nums ${diff === null ? "text-ink-3" : diff >= 0 ? "text-data" : "text-sig"}`}>{diff === null ? "—" : signed(diff)}</span>
              </div>
            );
          })}
          {top && Math.abs(top.diff) >= 0.3 && (
            <Takeaway tone={top.diff >= 0 ? "data" : "sig"}>
              On days you {habitName(top.name)}, your mood averages {fmtNum(Math.abs(top.diff))} points {top.diff >= 0 ? "higher" : "lower"} than days you skip it.
            </Takeaway>
          )}
        </>
      ) : <p className="text-[14px] text-ink-3">Track habits like <code className="text-tok-habit">[x]walk</code> and <code className="text-tok-habit">[ ]walk</code> to compare.</p>}
    </Panel>
  );
}

function Social({ d }: { d: D }) {
  const up = d.social.filter((s) => s.diff >= 0.3);
  return (
    <Panel n={7} title="People + places" right={`vs baseline ${fmtNum(d.base)}`}>
      <What>Your average mood on days you were with someone (<span className="text-tok-person">@</span>) or at a place (<span className="text-tok-place">!</span>), minus your baseline. Sorted by size of the difference.</What>
      {d.social.length ? (
        <>
          <ul>
            {d.social.map((s) => (
              <li key={`${s.kind}${s.key}`}>
                <Link href={`/${s.kind === "person" ? "people" : "places"}/${encodeURIComponent(s.key)}`}
                  className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 py-2 hover:bg-panel-2">
                  <span className={`truncate text-[15px] ${s.kind === "person" ? "text-tok-person" : "text-tok-place"}`}>{s.kind === "person" ? "@" : "!"}{slug(s.label)}</span>
                  <span className="sys text-[11px] text-ink-3">{s.n}d</span>
                  <span className={`num w-14 text-right text-[20px] ${s.diff >= 0 ? "text-data" : "text-sig"}`}>{signed(s.diff)}</span>
                </Link>
              </li>
            ))}
          </ul>
          {up.length > 0 && <Takeaway>Days with {up.slice(0, 3).map((s) => s.label).join(", ")} tend to be better than usual.</Takeaway>}
          <How>Only people and places on at least {d.minShared} days with a mood are listed. <code className="text-tok-person">~mentions</code> don’t count, only days you were actually with someone.</How>
        </>
      ) : <p className="text-[14px] text-ink-3">No one appears often enough yet (needs {d.minShared}+ days).</p>}
    </Panel>
  );
}

function Topics({ x }: { x: X }) {
  const maxTopic = Math.max(0.1, ...x.topics.map((t) => Math.abs(t.diff)));
  const head = x.topics.slice(0, 4);
  const topics = [...head, ...x.topics.slice(-3).filter((t) => !head.includes(t))];
  const best = x.topics[0], worst = x.topics[x.topics.length - 1];
  return (
    <Panel n={8} title="Topics vs mood" right="vs baseline">
      <What>Your mood on days tagged with each <span className="text-tok-tag">#topic</span>, minus your baseline. Shows the four highest and three lowest.</What>
      {topics.length ? (
        <>
          <ul className="space-y-3">
            {topics.map((t) => (
              <li key={t.name}>
                <Link href={`/timeline?tag=${encodeURIComponent(t.name)}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-[14px] hover:underline">
                  <span className="truncate text-tok-tag">#{t.name} <span className="text-ink-3">· {t.n}d</span></span>
                  <span className={`tabular-nums ${t.diff >= 0 ? "text-data" : "text-sig"}`}>{signed(t.diff)}</span>
                </Link>
                <div className="mt-1 flex h-1.5">
                  <span className="flex-1">{t.diff < 0 && <span className="ml-auto block h-full bg-sig" style={{ width: `${(Math.abs(t.diff) / maxTopic) * 100}%` }} />}</span>
                  <span className="w-px bg-line-strong" />
                  <span className="flex-1">{t.diff >= 0 && <span className="block h-full bg-data" style={{ width: `${(t.diff / maxTopic) * 100}%` }} />}</span>
                </div>
              </li>
            ))}
          </ul>
          {best && worst && best !== worst && (
            <Takeaway tone="quiet">
              <span className="text-tok-tag">#{best.name}</span> days are your brightest ({signed(best.diff)}); <span className="text-tok-tag">#{worst.name}</span> days your hardest ({signed(worst.diff)}).
            </Takeaway>
          )}
          <How>Only tags used on at least 5 days with a mood are included. Click a tag to see those entries.</How>
        </>
      ) : <p className="text-[14px] text-ink-3">Tag your days with #topics to compare.</p>}
    </Panel>
  );
}

function Battery({ x }: { x: X }) {
  const vals = x.social.map((s, i) => ({ i, v: s.mood, label: s.label })).filter((s): s is { i: number; v: number; label: string } => s.v !== null);
  const best = vals.reduce((a, b) => (b.v > a.v ? b : a), vals[0]);
  const worst = vals.reduce((a, b) => (b.v < a.v ? b : a), vals[0]);
  const people = (l: string) => (l === "0" ? "alone" : l === "1" ? "with one person" : `with ${l} people`);
  return (
    <Panel n={9} title="Social battery" right="avg mood">
      <What>Your average mood grouped by how many people you were with that day (<span className="text-tok-person">@</span> only). Shows whether company recharges or drains you.</What>
      <Columns data={x.social.map((s) => ({ label: `${s.label} ppl`, value: s.mood }))} highlight={best?.i} height={110} barMax={40} />
      <div className="sys -mt-1 flex justify-around text-[11px] text-ink-3">{x.social.map((s) => <span key={s.label}>{s.n}d</span>)}</div>
      {best && worst && best.i !== worst.i && (
        <Takeaway tone={best.v - worst.v < 0.3 ? "quiet" : "data"}>
          {best.v - worst.v < 0.3 ? "Company doesn’t seem to change your mood much either way."
            : <>You’re happiest {people(best.label)} ({fmtNum(best.v)}) and lowest {people(worst.label)} ({fmtNum(worst.v)}).</>}
        </Takeaway>
      )}
    </Panel>
  );
}

/* ================================================================ 04 */

function Extremes({ x }: { x: X }) {
  return (
    <Panel n={10} title="Best + worst days">
      <What>Your highest and lowest-mood days, and the people, places and tags that showed up on more than one of them.</What>
      <div className="grid gap-6 md:grid-cols-2">
        {([["Highs", x.extremes.best, x.extremes.bestThreads, "text-data"], ["Lows", x.extremes.worst, x.extremes.worstThreads, "text-sig"]] as const).map(([label, list, threads, cls]) => (
          <div key={label}>
            <div className={`sys mb-2 text-[12px] ${cls}`}>{label}</div>
            <ul className="space-y-2">
              {list.slice(0, 3).map((day) => {
                const e = entriesOnDate(day.date)[0];
                return (
                  <li key={day.date} className="grid grid-cols-[32px_minmax(0,1fr)] gap-2">
                    <span className={`num text-[22px] ${cls}`}>{fmtNum(day.mood, 0)}</span>
                    <Link href={e ? `/write?id=${e.id}` : `/calendar?d=${day.date}`} className="min-w-0 hover:underline">
                      <span className="disp block truncate text-[16px] text-ink">{e ? entryTitle(e.body).title : "—"}</span>
                      <span className="sys block text-[11px] text-ink-3">{fmtDate(day.date, { day: "2-digit", month: "short" })}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="sys mb-1.5 mt-4 text-[11px] text-ink-3">Shows up on several {label.toLowerCase()} (of top 5)</div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[13px]">
              {threads.length ? threads.map((t) => (
                <span key={t.kind + t.label} className={KIND_CLS[t.kind]}>{SIGIL[t.kind]}{slug(t.label)} <span className="text-ink-3">×{t.n}</span></span>
              )) : <span className="text-ink-3">Nothing repeats.</span>}
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function Writing({ x }: { x: X }) {
  const w = x.writing;
  const more = w.good !== null && w.low !== null ? (w.good > w.low * 1.15 ? "good" : w.low > w.good * 1.15 ? "low" : null) : null;
  return (
    <Panel n={11} title="Writing + streaks">
      <What>Average words written per day on good (7+) and low (≤4) days, and your longest run of good days.</What>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5">
        <Stat k="Words, good days" v={fmtNum(w.good, 0)} />
        <Stat k="Words, low days" v={fmtNum(w.low, 0)} />
        <Stat k="Words ↔ mood (r)" v={w.r === null ? "—" : signed(w.r, 2)} />
        <Stat k="Longest good run" v={`${w.longestGood}d`} />
      </dl>
      <Takeaway tone="quiet">
        {more ? <>You write more on {more} days. </> : <>You write about the same whatever your mood. </>}
        {w.longestGood > 1 && <>Your best streak was {w.longestGood} good days in a row, ending {fmtDate(w.longestGoodEnd, { day: "numeric", month: "short" })}.</>}
      </Takeaway>
    </Panel>
  );
}

/* ================================================================ 05 */

function Matrix({ x }: { x: X }) {
  // fewer metrics, bigger cells: the grid stays roughly the same size
  const size = Math.round(Math.max(56, Math.min(96, 640 / Math.max(1, x.keys.length))));
  const box = { width: size, minWidth: size, maxWidth: size, height: size };
  const big = size >= 80;
  return (
    <Panel n={12} title="Correlation matrix" right="same day / r">
      <What>
        Every numeric metric against every other, on the same day. Find a row and a column: the cell shows how closely they move together.
        Hover a cell for the exact value and number of days.
      </What>
      {x.keys.length >= 2 ? (
        <div className="grid items-start gap-8 xl:grid-cols-[auto_minmax(240px,320px)]">
          <div className="overflow-x-auto">
            <table className="border-separate border-spacing-1 text-[14px]">
              <thead>
                <tr>
                  <th />
                  {x.labels.map((l) => (
                    <th key={l} className="relative h-[120px] p-0 font-normal" style={{ ...box, height: 120 }}>
                      <span className="sys absolute bottom-2 left-1/2 origin-bottom-left -rotate-55 whitespace-nowrap text-[13px] text-ink-2">{l}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {x.matrix.map((row, i) => (
                  <tr key={x.keys[i]}>
                    <th className="sys whitespace-nowrap pr-3 text-right text-[13px] font-normal text-ink-2">{x.labels[i]}</th>
                    {row.map((c, j) => (
                      <td key={j} title={i === j ? x.labels[i] : `${x.labels[i]} × ${x.labels[j]}: r = ${c.r === null ? "n/a" : c.r.toFixed(2)} (${c.n} days), ${rWords(c.r)}`}
                        className={`text-center tabular-nums ${big ? "text-[17px]" : ""}`} style={{ ...box, ...(i === j ? { background: "var(--color-line)" } : cell(c.r)) }}>
                        {i === j || c.r === null || Math.abs(c.r) < 0.15 ? "" : c.r.toFixed(2).replace("0.", ".").replace("-.", "−.")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="space-y-3 text-[14px] leading-relaxed text-ink-2 xl:pt-[120px]">
            <div className="flex items-center gap-2"><span className="inline-block h-3 w-3 bg-data" /> <span><span className="text-ink">Green:</span> move together. When one is high, so is the other.</span></div>
            <div className="flex items-center gap-2"><span className="inline-block h-3 w-3 bg-sig" /> <span><span className="text-ink">Orange:</span> move apart. When one is high, the other tends to be low.</span></div>
            <p>Brighter means stronger. Blank cells mean no real link (under ±.15) or too few shared days.</p>
            <MatrixTop x={x} />
          </div>
        </div>
      ) : <p className="text-[14px] text-ink-3">Log at least two metrics for 10 days.</p>}
    </Panel>
  );
}

function MatrixTop({ x }: { x: X }) {
  const pairs: { a: string; b: string; r: number }[] = [];
  x.matrix.forEach((row, i) => row.forEach((c, j) => { if (j > i && c.r !== null) pairs.push({ a: x.labels[i], b: x.labels[j], r: c.r }); }));
  const top = pairs.sort((p, q) => Math.abs(q.r) - Math.abs(p.r)).filter((p) => Math.abs(p.r) >= 0.3).slice(0, 3);
  if (!top.length) return <Takeaway tone="quiet">No pair of metrics moves together strongly yet.</Takeaway>;
  return (
    <Takeaway>
      Strongest links:{" "}
      {top.map((p, i) => (
        <span key={p.a + p.b}>{i > 0 && "; "}{p.a} {p.r > 0 ? "with" : "against"} {p.b.toLowerCase()} <span className={p.r > 0 ? "text-data" : "text-sig"}>({signed(p.r, 2)})</span></span>
      ))}.
    </Takeaway>
  );
}

function HabitWeek({ x }: { x: X }) {
  return (
    <Panel n={13} title="Habit × weekday" right="% done">
      <What>For each habit, how often you did it on each weekday, out of the days you logged it. Brighter means more often.</What>
      {x.habitWeek.length ? (
        <>
          <div className="grid grid-cols-[100px_repeat(7,minmax(0,1fr))] gap-1 text-[12px]">
            <span />
            {"MTWTFSS".split("").map((dd, i) => <span key={i} className="sys text-center text-[11px] text-ink-3">{dd}</span>)}
            {x.habitWeek.map((h) => (
              <div key={h.name} className="contents">
                <span className="truncate self-center pr-2 capitalize text-ink">{habitName(h.name)}</span>
                {h.rates.map((r, i) => (
                  <span key={i} title={r === null ? "not logged" : pct(r)} className="flex h-8 items-center justify-center tabular-nums"
                    style={r === null ? { background: "var(--color-panel-2)" } : { background: `rgb(197 224 155 / ${0.08 + r * 0.8})`, color: r > 0.55 ? "#0b100c" : "var(--color-ink-2)" }}>
                    {r === null ? "" : Math.round(r * 100)}
                  </span>
                ))}
              </div>
            ))}
          </div>
          <Takeaway tone="quiet">Look for dark columns: those are the weekdays a habit tends to slip.</Takeaway>
        </>
      ) : <p className="text-[14px] text-ink-3">Track habits for a few weeks to see your weekly rhythm.</p>}
    </Panel>
  );
}

function PatternLog({ log }: { log: Log }) {
  return (
    <Panel n={14} title="Pattern log" right={`${log.length} findings · all history`}>
      <What>Every pattern strong enough to mention, strongest first. ▲ means mood or the second metric goes up; ▼ means it goes down.</What>
      {log.length ? (
        <ul className="max-h-[340px] divide-y divide-line overflow-y-auto pr-2">
          {log.map((i) => (
            <li key={i.kind + i.title} className="grid grid-cols-[22px_minmax(0,1fr)_110px] items-center gap-3 py-2.5">
              <span className={i.direction === "up" ? "text-data" : "text-sig"}>{i.direction === "up" ? "▲" : "▼"}</span>
              <span className="min-w-0">
                <span className="block truncate text-[14px] text-ink">{i.title}</span>
                <span className="block text-[13px] text-ink-3">{i.detail}</span>
              </span>
              <span>
                <Meter value={i.strength} color={i.direction === "up" ? "var(--color-data)" : "var(--color-sig)"} />
                <span className="sys mt-1 block text-[11px] text-ink-3">{strengthWord(i.strength)} · {i.n}d</span>
              </span>
            </li>
          ))}
        </ul>
      ) : <p className="text-[14px] text-ink-3">No clear patterns yet.</p>}
      <How>Correlations are only listed at r ±0.25 or more, and mood differences only when they’re large relative to your normal ups and downs. Anything based on fewer than 10 days (4 for habits, people and weekdays) is left out.</How>
    </Panel>
  );
}

/* ================================================================ bits */

function Stat({ k, v, warn = false }: { k: string; v: string | number; warn?: boolean }) {
  return (
    <div>
      <dt className="sys text-[11px] text-ink-3">{k}</dt>
      <dd className={`num mt-1 text-[26px] ${warn ? "text-sig" : "text-data"}`}>{v}</dd>
    </div>
  );
}

function Scatter({ pts }: { pts: { x: number; y: number }[] }) {
  const W = 520, H = 210, L = 40, B = 34;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const [x0, x1] = [Math.floor(Math.min(...xs)), Math.ceil(Math.max(...xs))];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const sx = (v: number) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - 10);
  const sy = (v: number) => 8 + (1 - (v - y0) / (y1 - y0 || 1)) * (H - B - 16);
  // least-squares fit
  const n = pts.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  const sxy = pts.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0), sxx = pts.reduce((a, p) => a + (p.x - mx) ** 2, 0);
  const slope = sxx ? sxy / sxx : 0, icpt = my - slope * mx;
  const ticks = Array.from({ length: x1 - x0 + 1 }, (_, i) => x0 + i).filter((_, i, a) => a.length <= 8 || i % 2 === 0);
  const mono = { fontFamily: "var(--font-plex-mono)" };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Hours slept against next-day mood">
      {ticks.map((t) => <line key={t} x1={sx(t)} x2={sx(t)} y1={8} y2={H - B - 8} stroke="#c5e09b" strokeOpacity={0.07} />)}
      {[0, 0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1={L} x2={W - 10} y1={8 + f * (H - B - 16)} y2={8 + f * (H - B - 16)} stroke="#c5e09b" strokeOpacity={0.07} />)}
      <rect x={L} y={8} width={W - L - 10} height={H - B - 16} fill="none" stroke="#c5e09b" strokeOpacity={0.14} />
      {pts.map((p, i) => <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={2.4} fill="#c5e09b" fillOpacity={0.85} />)}
      <line x1={sx(x0)} y1={sy(slope * x0 + icpt)} x2={sx(x1)} y2={sy(slope * x1 + icpt)} stroke="#ff6a3d" strokeWidth={1.5} />
      {ticks.map((t) => <text key={t} x={sx(t)} y={H - B + 8} textAnchor="middle" fill="#5f6a60" fontSize={12} style={mono}>{t}h</text>)}
      <text x={(L + W - 10) / 2} y={H - 4} textAnchor="middle" fill="#9aa596" fontSize={11} style={mono}>HOURS SLEPT →</text>
      <text x={L - 6} y={sy(y1) + 4} textAnchor="end" fill="#5f6a60" fontSize={12} style={mono}>{fmtNum(y1, 0)}</text>
      <text x={L - 6} y={sy(y0) + 4} textAnchor="end" fill="#5f6a60" fontSize={12} style={mono}>{fmtNum(y0, 0)}</text>
      <text x={12} y={(H - B) / 2} textAnchor="middle" fill="#9aa596" fontSize={11} style={mono} transform={`rotate(-90 12 ${(H - B) / 2})`}>NEXT-DAY MOOD →</text>
    </svg>
  );
}
