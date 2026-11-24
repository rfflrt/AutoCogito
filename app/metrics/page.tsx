import Link from "next/link";
import { Bars, Scatterplot, TimeSeries } from "@/components/hud/Charts";
import { Empty, Meter, PageHeader, Panel } from "@/components/hud/Panel";
import { HabitGrid } from "@/components/hud/HabitGrid";
import { AMBER, DATA, fmtNum } from "@/components/hud/viz";
import { habitLogs, habitNames, habitStreak, metricDefsInUse, metricSeries, textMetricCounts, type MetricDef } from "@/lib/repo";
import { scatter } from "@/lib/insights";
import { addDays, daysBetween, fmtDate, parseYmd, today, WEEKDAYS } from "@/lib/dates";

export const dynamic = "force-dynamic";

const RANGES = ["30", "60", "90", "365"];

export default async function MetricsPage({ searchParams }: { searchParams: Promise<{ m?: string; range?: string; vs?: string }> }) {
  const sp = await searchParams;
  const defs = metricDefsInUse().filter((d) => d.n > 0);
  const numeric = defs.filter((d) => d.type !== "text");
  const texts = defs.filter((d) => d.type === "text");
  const habits = habitNames();
  const t = today();

  if (!defs.length && !habits.length) {
    return (
      <>
        <PageHeader crumb="Body / Quantified signals" title="Metrics" />
        <Empty href="/write" cta="Log metrics">No metrics yet. Add <span className="text-tok-metric">mood:7 sleep:8</span> to an entry.</Empty>
      </>
    );
  }

  const range = RANGES.includes(sp.range ?? "") ? sp.range! : "60";
  const from = addDays(t, -Number(range) + 1);
  const href = (patch: Record<string, string>) => `/metrics?${new URLSearchParams({ range, ...(sp.m ? { m: sp.m } : {}), ...patch })}`;
  const sel = numeric.find((d) => d.key === sp.m);

  // best streak over all history
  const allLogs = habitLogs("0000-01-01");
  const streaks: Record<string, { current: number; best: number }> = {};
  for (const h of habits) {
    let best = 0, run = 0, prev: string | null = null;
    for (const l of allLogs.filter((x) => x.name === h.name)) {
      run = l.done ? (prev && daysBetween(prev, l.date) === 1 && run > 0 ? run + 1 : 1) : 0;
      prev = l.date;
      best = Math.max(best, run);
    }
    streaks[h.name] = { current: habitStreak(h.name), best };
  }

  return (
    <>
      <PageHeader crumb="Body / Quantified signals" title="Metrics" sub="Observe the pattern. Not the score." />

      <div className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-2">
        <span className="sys text-[11px] text-data">All metrics &nbsp;/&nbsp; {fmtDate(from, { day: "2-digit", month: "short" }).toUpperCase()} — {fmtDate(t).toUpperCase()}</span>
        <span className="ml-auto flex gap-3">
          {RANGES.map((r) => (
            <Link key={r} href={href({ range: r })} className={`sys px-1.5 py-0.5 text-[10px] ${range === r ? "glass text-white" : "text-sig hover:text-ink"}`}>{r === "365" ? "1 year" : `${r} days`}</Link>
          ))}
        </span>
        <Link href="/settings" className="hud-link">Manage metrics →</Link>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {numeric.map((d, i) => <SignalCard key={d.key} def={d} n={i + 1} from={from} to={t} href={href({ m: d.key })} active={sel?.key === d.key} />)}
      </div>

      {sel && <Detail def={sel} range={range} from={from} numeric={numeric} vsKey={sp.vs} />}

      {habits.length > 0 && (
        <Panel n={numeric.length + 1} title="Habit telemetry — 60 days" className="mt-5" id="habits">
          <HabitGrid logs={habitLogs(addDays(t, -59))} names={habits.map((h) => h.name)} days={60} streaks={streaks} />
          <p className="sys mt-2 text-[9px] text-ink-3">Streaks count through today</p>
        </Panel>
      )}

      {texts.length > 0 && (
        <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {texts.map((d, i) => (
            <Panel key={d.key} n={numeric.length + 2 + i} title={d.label}>
              <ul className="space-y-2.5">
                {textMetricCounts(d.key).slice(0, 8).map((x, j, arr) => (
                  <li key={x.text}>
                    <div className="mb-1 flex justify-between text-[12px]"><span className="text-ink">{x.text}</span><span className="text-data">{x.n}</span></div>
                    <Meter value={x.n} max={arr[0].n} />
                  </li>
                ))}
              </ul>
            </Panel>
          ))}
        </div>
      )}
    </>
  );
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function SignalCard({ def, n, from, to, href, active }: { def: MetricDef & { n: number }; n: number; from: string; to: string; href: string; active: boolean }) {
  const series = metricSeries(def.key, from);
  const recent = avg(series.filter((s) => s.date > addDays(to, -7)).map((s) => s.value));
  const base = avg(series.map((s) => s.value));
  const delta = recent !== null && base !== null ? recent - base : null;
  const sd = base === null ? 0 : Math.sqrt(series.reduce((a, s) => a + (s.value - base) ** 2, 0) / Math.max(1, series.length));
  const meaningful = delta !== null && Math.abs(delta) >= Math.max(0.05, sd * 0.3);
  const worse = meaningful && (delta! > 0) !== !!def.higher_is_better;
  const color = worse ? AMBER : DATA;
  const unit = def.unit === "h" ? "h" : "";

  // chart
  const W = 560, H = 80, L = 30;
  const tgt = def.target;
  const withT = tgt === null ? series.map((s) => s.value) : [...series.map((s) => s.value), tgt];
  const lo = def.type === "rating" && def.min !== null ? def.min : Math.min(...withT);
  const hi = def.type === "rating" && def.max !== null ? def.max : Math.max(...withT);
  const onTarget = (v: number) => (def.higher_is_better ? v >= tgt! : v <= tgt!);
  const met = tgt === null ? 0 : series.filter((s) => onTarget(s.value)).length;
  const span = Math.max(1, daysBetween(from, to));
  const x = (d: string) => L + (daysBetween(from, d) / span) * (W - L);
  const y = (v: number) => 6 + (1 - (v - lo) / (hi - lo || 1)) * (H - 12);
  const path = series.map((s, i) => `${i ? "L" : "M"}${x(s.date).toFixed(1)},${y(s.value).toFixed(1)}`).join("");
  const ticks = [from, addDays(from, Math.round(span / 2)), to];

  return (
    <Link href={href} className={`hud-panel block transition-colors hover:border-line-strong ${active ? "!border-sig" : ""}`}>
      <div className="hud-head"><h2 className="hud-tab">{String(n).padStart(2, "0")} / {def.label}</h2></div>
      <div className="px-4 pb-4 pt-4">
        <div className="flex items-baseline gap-10">
          <span className="num text-[44px]" style={{ color }}>{fmtNum(recent)}{recent === null ? "" : unit}</span>
          <span className="sys text-[10px]" style={{ color }}>
            {delta === null || Math.abs(delta) < 0.05 ? "≈ baseline" : `${delta > 0 ? "↑" : "↓"} ${fmtNum(Math.abs(delta))}${unit} / baseline`}
          </span>
          {tgt !== null && series.length > 0 && (
            <span className="sys ml-auto text-right text-[10px] leading-tight text-ink-2">
              On target<br />
              <span className={met / series.length >= 0.7 ? "text-data" : met / series.length >= 0.4 ? "text-warn" : "text-sig"}>{met} / {series.length} days · {Math.round((met / series.length) * 100)}%</span>
            </span>
          )}
        </div>
        {series.length > 1 ? (
          <svg viewBox={`0 0 ${W} ${H + 22}`} className="mt-3 block w-full" role="img" aria-label={`${def.label} over the selected range`}>
            {[0, 0.5, 1].map((f) => <line key={f} x1={L} x2={W} y1={6 + f * (H - 12)} y2={6 + f * (H - 12)} stroke="#c5e09b" strokeOpacity={f === 0.5 ? 0.05 : 0.1} />)}
            <text x={0} y={10} fill="#5f6a60" fontSize={9} style={{ fontFamily: "var(--font-plex-mono)" }}>{fmtNum(hi, 0)}</text>
            <text x={0} y={H - 4} fill="#5f6a60" fontSize={9} style={{ fontFamily: "var(--font-plex-mono)" }}>{fmtNum(lo, 0)}</text>
            {tgt !== null && (
              <g>
                <line x1={L} x2={W} y1={y(tgt)} y2={y(tgt)} stroke="#ff6a3d" strokeWidth={1} strokeDasharray="4 4" />
                <text x={W} y={y(tgt) - 4} textAnchor="end" fill="#ff6a3d" fontSize={9} style={{ fontFamily: "var(--font-plex-mono)" }}>TARGET {def.higher_is_better ? "≥" : "≤"} {fmtNum(tgt)}</text>
              </g>
            )}
            <path d={path} fill="none" stroke={color} strokeWidth={1.4} strokeLinejoin="round" />
            {ticks.map((d, i) => (
              <text key={d} x={x(d)} y={H + 16} fill="#5f6a60" fontSize={9} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"} style={{ fontFamily: "var(--font-plex-mono)" }}>
                {fmtDate(d, { day: "2-digit", month: "short" }).toUpperCase()}
              </text>
            ))}
          </svg>
        ) : <p className="mt-6 text-[12px] text-ink-3">Need at least two days in this range.</p>}
      </div>
    </Link>
  );
}

function Detail({ def, range, from, numeric, vsKey }: { def: MetricDef; range: string; from: string; numeric: MetricDef[]; vsKey?: string }) {
  const series = metricSeries(def.key, from);
  const vals = series.map((s) => s.value);
  const byWd = Array.from({ length: 7 }, (_, i) => (i + 1) % 7).map((w) => {
    const xs = series.filter((s) => parseYmd(s.date).getDay() === w).map((s) => s.value);
    return { label: WEEKDAYS[w], value: xs.length ? Number(avg(xs)!.toFixed(2)) : 0 };
  });
  const vs = numeric.find((d) => d.key === vsKey && d.key !== def.key) ?? numeric.find((d) => d.key !== def.key && (def.key === "mood" ? d.key === "sleep" : d.key === "mood"));
  const sc = vs ? scatter(vs.key, def.key) : null;
  const domain: [number | "auto", number | "auto"] | undefined = def.type === "rating" && def.min !== null && def.max !== null ? [def.min, def.max] : undefined;
  const strength = (r: number) => (Math.abs(r) > 0.5 ? "strong" : Math.abs(r) > 0.3 ? "moderate" : Math.abs(r) > 0.15 ? "weak" : "no clear") + " link";

  return (
    <div className="mt-5 space-y-5">
      <Panel title={`Signal detail / ${def.label}${def.unit ? ` (${def.unit})` : ""}`} right={<Link href={`/metrics?range=${range}`} className="hud-link">Close ×</Link>}>
        <div className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[["Average", fmtNum(avg(vals))], ["Min", fmtNum(vals.length ? Math.min(...vals) : null)], ["Max", fmtNum(vals.length ? Math.max(...vals) : null)], ["Days logged", String(vals.length)]].map(([k, v]) => (
            <div key={k}><div className="sys text-[10px] text-ink-3">{k}</div><div className="num text-[30px] text-data">{v}</div></div>
          ))}
        </div>
        {series.length > 1 ? <TimeSeries data={series} unit={def.unit} domain={domain} name={def.label} height={240} target={def.target} /> : <p className="text-[12px] text-ink-3">Need at least two days of data.</p>}
      </Panel>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title={`${def.label} by weekday`}>
          <Bars data={byWd} name={`Avg ${def.label.toLowerCase()}`} unit={def.unit} />
        </Panel>
        <Panel
          title={vs ? `${vs.label} vs ${def.label}` : "Correlation"}
          right={
            <form action="/metrics" className="flex items-center gap-2">
              <input type="hidden" name="m" value={def.key} />
              <input type="hidden" name="range" value={range} />
              <select name="vs" defaultValue={vs?.key} className="hud-input !w-auto !py-0.5 !text-[11px]" aria-label="Compare with">
                {numeric.filter((d) => d.key !== def.key).map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
              </select>
              <button className="hud-link">↻</button>
            </form>
          }
        >
          {sc && sc.points.length >= 3 ? (
            <>
              <Scatterplot points={sc.points} xLabel={vs!.label} yLabel={def.label} />
              <p className="mt-2 text-[11px] text-ink-2">
                r = {sc.r?.toFixed(2)} across {sc.points.length} days · {strength(sc.r ?? 0)}. They move together; that does not mean one causes the other.
              </p>
            </>
          ) : <p className="text-[12px] text-ink-3">Not enough overlapping days.</p>}
        </Panel>
      </div>
    </div>
  );
}
