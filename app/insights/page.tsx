import Link from "next/link";
import { Banner, Empty, PageHeader, Panel } from "@/components/hud/Panel";
import { Columns } from "@/components/hud/Columns";
import { insightPanels } from "@/lib/insights";
import { fmtNum } from "@/components/hud/viz";
import { Extras } from "./Extras";

export const dynamic = "force-dynamic";

export default async function InsightsPage() {
  const d = insightPanels(90);
  const enough = d.base !== null && (d.sleepPts.length >= 5 || d.lagged.length || d.habits.length || d.social.length);
  const maxLag = Math.max(0.1, ...d.lagged.map((l) => Math.abs(l.diff)));
  const best = d.weekday.reduce((bi, w, i, arr) => ((w.value ?? -1) > (arr[bi].value ?? -1) ? i : bi), 0);

  return (
    <>
      <PageHeader crumb="Analysis / Pattern recognition" title="Insights" sub="Associations, not instructions. Your life is not a formula." />

      {!enough ? (
        <Empty href="/write" cta="Log a day">Not enough data yet. Insights need about 10 days of metrics such as mood and sleep.</Empty>
      ) : (
        <>
          <Banner className="mb-6 !py-3.5">
            <span className="sys text-[11px] text-white">Pattern window / last {d.days} days</span>
            <span className="sys ml-auto text-[10px] text-ink">{d.pairedDays} paired days &nbsp;/&nbsp; Exploratory</span>
          </Banner>

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel n={1} title="Sleep ↔ next-day mood">
              {d.sleepPts.length >= 3 ? <Scatter pts={d.sleepPts} /> : <p className="text-[12px] text-ink-3">Log sleep and mood on consecutive days to see this.</p>}
              <div className="sys mt-3 text-[10px] text-data">
                r = {d.sleepR === null ? "—" : `${d.sleepR >= 0 ? "+" : "−"}${Math.abs(d.sleepR).toFixed(2)}`} &nbsp;/&nbsp; {d.sleepPts.length} paired days
              </div>
            </Panel>

            <Panel n={2} title="Yesterday → today">
              <div className="sys mb-4 text-[9px] text-ink-3">Difference in next-day mood, above vs below your usual</div>
              {d.lagged.length ? (
                <ul className="space-y-4">
                  {d.lagged.map((l) => {
                    const pos = l.diff >= 0;
                    return (
                      <li key={l.label} className="grid grid-cols-[150px_minmax(0,1fr)_56px] items-center gap-4 text-[12px]">
                        <span className="truncate text-ink">{l.label}</span>
                        <span className="h-4 border-l border-line-strong pl-3">
                          <span className="block h-full" style={{ width: `${(Math.abs(l.diff) / maxLag) * 100}%`, background: pos ? "var(--color-data)" : "var(--color-sig)" }} />
                        </span>
                        <span className={`text-right tabular-nums ${pos ? "text-data" : "text-sig"}`}>{pos ? "+" : "−"}{Math.abs(l.diff).toFixed(1)}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="text-[12px] text-ink-3">Not enough consecutive days yet.</p>}
            </Panel>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <Panel n={3} title="Habits vs mood">
              {d.habits.length ? (
                <>
                  <div className="sys grid grid-cols-[minmax(0,1fr)_80px_80px] gap-2 text-[9px] text-ink-3">
                    <span /><span className="text-center">Done</span><span className="text-center">Missed</span>
                  </div>
                  {d.habits.map((h) => (
                    <div key={h.name} className="grid grid-cols-[minmax(0,1fr)_80px_80px] items-center gap-2 py-3">
                      <span className="truncate text-[13px] capitalize text-ink">{h.name.replace(/[-_]/g, " ")}</span>
                      <span className="num text-center text-[26px] text-data">{fmtNum(h.done)}</span>
                      <span className="num text-center text-[26px] text-ink-2">{fmtNum(h.missed)}</span>
                    </div>
                  ))}
                  <div className="sys mt-2 text-[9px] text-ink-3">Avg mood / same day</div>
                </>
              ) : <p className="text-[12px] text-ink-3">Track habits like [x]walk to compare.</p>}
            </Panel>

            <Panel n={4} title="People + places">
              <div className="sys mb-3 text-[9px] text-ink-3">Vs personal baseline {fmtNum(d.base)}</div>
              {d.social.length ? (
                <ul>
                  {d.social.map((s) => (
                    <li key={`${s.kind}${s.key}`}>
                      <Link href={`/${s.kind === "person" ? "people" : "places"}/${encodeURIComponent(s.key)}`}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-2.5 hover:bg-panel-2">
                        <span className={`truncate text-[13px] ${s.kind === "person" ? "text-tok-person" : "text-tok-place"}`}>
                          {s.kind === "person" ? "@" : "!"}{s.label.replace(/\s+/g, "-").toLowerCase()}
                        </span>
                        <span className={`num text-[22px] ${s.diff >= 0 ? "text-data" : "text-sig"}`}>{s.diff >= 0 ? "+" : "−"}{Math.abs(s.diff).toFixed(1)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-[12px] text-ink-3">No one appears often enough yet.</p>}
              <div className="sys mt-3 text-[9px] text-ink-3">Minimum {d.minShared} shared days</div>
            </Panel>

            <Panel n={5} title="Weekday rhythm" bodyClass="px-4 pb-3 pt-4">
              <Columns data={d.weekday} highlight={best} height={150} barMax={28} />
            </Panel>
          </div>

          <Extras startAt={6} />

          <h2 className="title-card mt-10 text-[30px] text-sig">Signal ≠ cause</h2>
          <p className="mt-3 max-w-3xl text-[12px] leading-relaxed text-ink-2">
            These are observational associations, not predictions or medical advice. Small samples, missing days and context can change the picture.
            Explore the underlying entries.
          </p>
        </>
      )}
    </>
  );
}

function Scatter({ pts }: { pts: { x: number; y: number }[] }) {
  const W = 520, H = 200, L = 40, B = 24;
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
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Sleep hours against next-day mood">
      {ticks.map((t) => <line key={t} x1={sx(t)} x2={sx(t)} y1={8} y2={H - B} stroke="#c5e09b" strokeOpacity={0.07} />)}
      {[0, 0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1={L} x2={W - 10} y1={8 + f * (H - B - 16)} y2={8 + f * (H - B - 16)} stroke="#c5e09b" strokeOpacity={0.07} />)}
      <rect x={L} y={8} width={W - L - 10} height={H - B - 16} fill="none" stroke="#c5e09b" strokeOpacity={0.14} />
      {pts.map((p, i) => <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={2.4} fill="#c5e09b" fillOpacity={0.85} />)}
      <line x1={sx(x0)} y1={sy(slope * x0 + icpt)} x2={sx(x1)} y2={sy(slope * x1 + icpt)} stroke="#ff6a3d" strokeWidth={1.5} />
      {ticks.map((t) => <text key={t} x={sx(t)} y={H - 6} textAnchor="middle" fill="#5f6a60" fontSize={10} style={{ fontFamily: "var(--font-plex-mono)" }}>{t}h</text>)}
      <text x={4} y={14} fill="#5f6a60" fontSize={9} style={{ fontFamily: "var(--font-plex-mono)" }}>MOOD</text>
    </svg>
  );
}
