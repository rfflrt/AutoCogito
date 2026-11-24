import Link from "next/link";
import { Bars, Scatterplot, TimeSeries } from "@/components/hud/Charts";
import { Empty, Meter, PageHeader, Panel } from "@/components/hud/Panel";
import { HabitGrid } from "@/components/hud/HabitGrid";
import { Sparkline } from "@/components/hud/StatTile";
import { VIZ, fmtNum } from "@/components/hud/viz";
import { habitLogs, habitNames, habitStreak, metricDefsInUse, metricSeries, textMetricCounts } from "@/lib/repo";
import { scatter } from "@/lib/insights";
import { addDays, parseYmd, today, WEEKDAYS } from "@/lib/dates";

export const dynamic = "force-dynamic";

const RANGES = [
  { k: "30", label: "30d" },
  { k: "90", label: "90d" },
  { k: "365", label: "1y" },
  { k: "all", label: "all" },
];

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
        <PageHeader title="Metrics" />
        <Empty href="/write" cta="Log metrics">No metrics yet. Add <span className="font-mono text-tok-metric">mood:7 sleep:8</span> to an entry.</Empty>
      </>
    );
  }

  const sel = numeric.find((d) => d.key === sp.m) ?? numeric[0];
  const range = RANGES.some((r) => r.k === sp.range) ? sp.range! : "90";
  const from = range === "all" ? undefined : addDays(t, -Number(range));
  const series = sel ? metricSeries(sel.key, from) : [];
  const vals = series.map((s) => s.value);
  const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  const half = Math.floor(vals.length / 2);
  const trend = vals.length >= 6 ? avg2(vals.slice(half)) - avg2(vals.slice(0, half)) : null;
  const byWd = Array.from({ length: 7 }, (_, i) => (i + 1) % 7).map((w) => {
    const xs = series.filter((s) => parseYmd(s.date).getDay() === w).map((s) => s.value);
    return { label: WEEKDAYS[w], value: xs.length ? Number(avg2(xs).toFixed(2)) : 0 };
  });
  const vs = numeric.find((d) => d.key === sp.vs && d.key !== sel?.key) ?? numeric.find((d) => d.key !== sel?.key && (sel?.key === "mood" ? d.key === "sleep" : d.key === "mood"));
  const sc = sel && vs ? scatter(vs.key, sel.key) : null;
  const href = (patch: Record<string, string>) => `/metrics?${new URLSearchParams({ m: sel?.key ?? "", range, ...(vs ? { vs: vs.key } : {}), ...patch })}`;
  const domain: [number | "auto", number | "auto"] | undefined = sel?.type === "rating" && sel.min !== null && sel.max !== null ? [sel.min, sel.max] : undefined;
  const hLogs = habitLogs(addDays(t, -59));

  return (
    <>
      <PageHeader title="Metrics" sub="Your life telemetry. Pick a signal to inspect it." />

      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {numeric.map((d) => {
          const s = metricSeries(d.key, addDays(t, -30));
          const last = s[s.length - 1];
          const active = d.key === sel?.key;
          return (
            <Link key={d.key} href={href({ m: d.key })}
              className={`hud-panel block p-3 transition-colors ${active ? "!border-neon" : "hover:border-line-strong"}`}>
              <div className="hud-label">{d.label}</div>
              <div className="mt-1 flex items-end justify-between">
                <span className="font-cond text-2xl font-semibold tabular-nums text-ink">{fmtNum(last?.value)}<span className="text-xs text-ink-3">{d.unit}</span></span>
                <Sparkline values={s.map((x) => x.value)} width={60} height={22} color={active ? "var(--color-neon)" : "var(--color-ink-3)"} />
              </div>
            </Link>
          );
        })}
      </div>

      {sel && (
        <>
          <Panel
            title={`${sel.label}${sel.unit ? ` (${sel.unit})` : ""}`}
            kicker="SIG"
            right={
              <div className="flex gap-1 font-mono text-[11px]">
                {RANGES.map((r) => (
                  <Link key={r.k} href={href({ range: r.k })} className={`px-2 py-0.5 font-cond text-[12px] font-semibold uppercase tracking-wider ${range === r.k ? "bg-neon text-white" : "text-ink-3 hover:text-ink"}`}>{r.label}</Link>
                ))}
              </div>
            }
          >
            <div className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-5">
              <Stat label="Average" value={fmtNum(avg)} />
              <Stat label="Min" value={fmtNum(vals.length ? Math.min(...vals) : null)} />
              <Stat label="Max" value={fmtNum(vals.length ? Math.max(...vals) : null)} />
              <Stat label="Days logged" value={String(vals.length)} />
              <Stat
                label="Trend"
                value={trend === null ? "—" : `${trend > 0 ? "▲" : "▼"} ${fmtNum(Math.abs(trend))}`}
                cls={trend === null || Math.abs(trend) < 0.05 ? "" : (trend > 0) === !!sel.higher_is_better ? "text-good" : "text-bad"}
              />
            </div>
            {series.length > 1 ? <TimeSeries data={series} unit={sel.unit} domain={domain} name={sel.label} height={260} /> : <p className="text-sm text-ink-3">Need at least two days of data.</p>}
          </Panel>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Panel title={`${sel.label} by weekday`} kicker="WD">
              <Bars data={byWd} name={`Avg ${sel.label.toLowerCase()}`} unit={sel.unit} color={VIZ[0]} />
            </Panel>
            <Panel
              title={vs ? `${vs.label} vs ${sel.label}` : "Correlation"}
              kicker="XY"
              right={
                <form action="/metrics" className="flex items-center gap-2">
                  <input type="hidden" name="m" value={sel.key} />
                  <input type="hidden" name="range" value={range} />
                  <select name="vs" defaultValue={vs?.key} className="hud-input !w-auto !py-0.5 !text-xs" aria-label="Compare with">
                    {numeric.filter((d) => d.key !== sel.key).map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
                  </select>
                  <button className="hud-btn hud-btn-blue !px-2 !py-0.5">↻</button>
                </form>
              }
            >
              {sc && sc.points.length >= 3 ? (
                <>
                  <Scatterplot points={sc.points} xLabel={vs!.label} yLabel={sel.label} />
                  <p className="mt-2 font-mono text-xs text-ink-2">
                    r = {sc.r?.toFixed(2)} across {sc.points.length} days · {strength(sc.r ?? 0)}. This shows the two move together, not that one causes the other.
                  </p>
                </>
              ) : <p className="text-sm text-ink-3">Not enough overlapping days.</p>}
            </Panel>
          </div>
        </>
      )}

      {habits.length > 0 && (
        <Panel title="Habits · 60 days" kicker="HAB" className="mt-4" bodyClass="p-4" >
          <div id="habits" className="grid gap-6 xl:grid-cols-[1fr_300px]">
            <HabitGrid logs={hLogs} names={habits.map((h) => h.name)} days={60} cell={12} />
            <ul className="space-y-3">
              {habits.map((h) => (
                <li key={h.name}>
                  <div className="mb-1 flex items-baseline justify-between font-mono text-xs">
                    <span className="text-ink">{h.name}</span>
                    <span className="text-ink-3">{Math.round((h.done / h.n) * 100)}% · streak <span className="text-ink">{habitStreak(h.name)}</span></span>
                  </div>
                  <Meter value={h.done} max={h.n} color="#b04fd6" />
                </li>
              ))}
            </ul>
          </div>
        </Panel>
      )}

      {texts.length > 0 && (
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {texts.map((d) => (
            <Panel key={d.key} title={d.label} kicker="TXT">
              <ul className="space-y-2">
                {textMetricCounts(d.key).slice(0, 8).map((x, i, arr) => (
                  <li key={x.text}>
                    <div className="flex justify-between font-mono text-xs"><span className="text-ink">{x.text}</span><span className="text-ink-3">{x.n}</span></div>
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

const avg2 = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const strength = (r: number) => (Math.abs(r) > 0.5 ? "strong" : Math.abs(r) > 0.3 ? "moderate" : Math.abs(r) > 0.15 ? "weak" : "no clear") + " link";

function Stat({ label, value, cls = "" }: { label: string; value: string; cls?: string }) {
  return (
    <div>
      <div className="hud-label">{label}</div>
      <div className={`font-cond text-3xl font-semibold tabular-nums text-ink ${cls}`}>{value}</div>
    </div>
  );
}
