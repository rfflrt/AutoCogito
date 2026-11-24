import Link from "next/link";
import { Meter, Panel } from "@/components/hud/Panel";
import { Columns } from "@/components/hud/Columns";
import { computeInsights, insightExtras } from "@/lib/insights";
import { entriesOnDate } from "@/lib/repo";
import { entryTitle } from "@/lib/entryText";
import { fmtDate } from "@/lib/dates";
import { fmtNum } from "@/components/hud/viz";

const pct = (v: number) => `${Math.round(v * 100)}%`;
const signed = (v: number, d = 1) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(d)}`;
const KIND_CLS: Record<string, string> = { person: "text-tok-person", place: "text-tok-place", tag: "text-tok-tag" };
const SIGIL: Record<string, string> = { person: "@", place: "!", tag: "#" };
const slug = (s: string) => s.replace(/\s+/g, "-").toLowerCase();

/** Correlation cell: green for moving together, orange for moving apart, brightness = strength. */
function cell(r: number | null): React.CSSProperties {
  if (r === null) return { background: "var(--color-panel-2)" };
  const a = Math.min(0.85, Math.abs(r) * 0.95);
  return { background: r >= 0 ? `rgb(197 224 155 / ${a})` : `rgb(255 106 61 / ${a})`, color: Math.abs(r) > 0.45 ? "#0b100c" : "var(--color-ink)" };
}

export function Extras({ startAt = 6 }: { startAt?: number }) {
  const x = insightExtras(90);
  const log = computeInsights();
  let n = startAt;
  const maxTopic = Math.max(0.1, ...x.topics.map((t) => Math.abs(t.diff)));
  const topics = [...x.topics.slice(0, 4), ...x.topics.slice(-3).filter((t) => !x.topics.slice(0, 4).includes(t))];
  const maxBin = Math.max(1, ...(x.distribution?.bins ?? [1]));
  const bestSocial = x.social.reduce((bi, s, i, arr) => ((s.mood ?? -1) > (arr[bi].mood ?? -1) ? i : bi), 0);

  return (
    <>
      {/* ----------------------------------------------------- matrix + distribution */}
      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Panel n={n++} title="Correlation matrix" right="same day / r">
          {x.keys.length >= 2 ? (
            <div className="overflow-x-auto">
              <table className="border-separate border-spacing-[3px] text-[10px]">
                <thead>
                  <tr>
                    <th />
                    {x.labels.map((l) => (
                      <th key={l} className="relative h-[86px] w-9 min-w-9 max-w-9 p-0 font-normal">
                        <span className="sys absolute bottom-1 left-1/2 origin-bottom-left -rotate-60 whitespace-nowrap text-[9px] text-ink-2">{l}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {x.matrix.map((row, i) => (
                    <tr key={x.keys[i]}>
                      <th className="sys whitespace-nowrap pr-2 text-right text-[9px] font-normal text-ink-2">{x.labels[i]}</th>
                      {row.map((c, j) => (
                        <td key={j} title={i === j ? x.labels[i] : `${x.labels[i]} × ${x.labels[j]}: r = ${c.r === null ? "n/a" : c.r.toFixed(2)} (${c.n} days)`}
                          className="h-9 w-9 min-w-9 max-w-9 text-center tabular-nums" style={i === j ? { background: "var(--color-line)" } : cell(c.r)}>
                          {i === j || c.r === null || Math.abs(c.r) < 0.15 ? "" : c.r.toFixed(1).replace("0.", ".").replace("-.", "−.")}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="sys mt-3 flex flex-wrap gap-5 text-[9px] text-ink-3">
                <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 bg-data" /> Move together</span>
                <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 bg-sig" /> Move apart</span>
                <span>Blank = |r| under .15 or too few days</span>
              </div>
            </div>
          ) : <p className="text-[12px] text-ink-3">Log at least two metrics for {10} days.</p>}
        </Panel>

        <Panel n={n++} title="Mood distribution" right={x.distribution ? `${x.distribution.n} days` : undefined}>
          {x.distribution ? (
            <>
              <div className="flex h-[150px] items-end gap-1.5">
                {x.distribution.bins.map((b, i) => (
                  <div key={i} className="flex flex-1 flex-col items-center justify-end">
                    <span className="mb-1 text-[9px] text-ink-3">{b || ""}</span>
                    <span className="w-full" style={{ height: `${(b / maxBin) * 110}px`, minHeight: b ? 3 : 1, background: !b ? "var(--color-line)" : i + 1 <= 4 ? "var(--color-sig)" : i + 1 >= 7 ? "var(--color-data)" : "var(--color-data-dim)" }} />
                    <span className="sys mt-2 text-[9px] text-ink-3">{i + 1}</span>
                  </div>
                ))}
              </div>
              <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3">
                <Stat k="Average" v={fmtNum(x.distribution.mean)} />
                <Stat k="Volatility (sd)" v={fmtNum(x.distribution.sd)} />
                <Stat k="Good days (7+)" v={pct(x.distribution.good)} />
                <Stat k="Low days (≤4)" v={pct(x.distribution.low)} warn={x.distribution.low > 0.2} />
              </dl>
            </>
          ) : <p className="text-[12px] text-ink-3">No mood logged in this window.</p>}
        </Panel>
      </div>

      {/* ----------------------------------------------------- topics, social, momentum */}
      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Panel n={n++} title="Topics vs mood" right="vs baseline">
          {topics.length ? (
            <ul className="space-y-3">
              {topics.map((t) => (
                <li key={t.name}>
                  <Link href={`/timeline?tag=${encodeURIComponent(t.name)}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-[12px] hover:underline">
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
          ) : <p className="text-[12px] text-ink-3">Tag your days with #topics to compare.</p>}
          <div className="sys mt-4 text-[9px] text-ink-3">Minimum 5 tagged days</div>
        </Panel>

        <Panel n={n++} title="Social battery" bodyClass="px-4 pb-3 pt-4">
          <Columns data={x.social.map((s) => ({ label: `${s.label} ppl`, value: s.mood }))} highlight={bestSocial} height={130} barMax={40} />
          <div className="sys mt-1 flex justify-between text-[9px] text-ink-3">
            <span>Avg mood by people seen that day</span>
            <span>{x.social.map((s) => s.n).join(" / ")} days</span>
          </div>
        </Panel>

        <Panel n={n++} title="Momentum" right="30d vs prior 30d">
          {x.momentum.length ? (
            <ul className="space-y-2.5">
              {x.momentum.slice(0, 7).map((m) => {
                const meaningful = Math.abs(m.effect) >= 0.25;
                const better = (m.delta > 0) === m.higher;
                const cls = !meaningful ? "text-ink-2" : better ? "text-data" : "text-sig";
                const u = m.unit === "h" ? "h" : "";
                return (
                  <li key={m.key} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-3 text-[12px]">
                    <Link href={`/metrics?m=${m.key}`} className="truncate text-ink hover:underline">{m.label}</Link>
                    <span className="tabular-nums text-ink-3">{fmtNum(m.prev)}{u} → {fmtNum(m.recent)}{u}</span>
                    <span className={`w-14 text-right tabular-nums ${cls}`}>{!meaningful ? "≈" : m.delta > 0 ? "▲" : "▼"} {fmtNum(Math.abs(m.delta))}</span>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-[12px] text-ink-3">Needs about two months of data.</p>}
          <div className="sys mt-4 text-[9px] text-ink-3">Green = better for you / orange = worse</div>
        </Panel>
      </div>

      {/* ----------------------------------------------------- extremes + habit week */}
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Panel n={n++} title="Best + worst days">
          <div className="grid gap-6 md:grid-cols-2">
            {([["Highs", x.extremes.best, x.extremes.bestThreads, "text-data"], ["Lows", x.extremes.worst, x.extremes.worstThreads, "text-sig"]] as const).map(([label, list, threads, cls]) => (
              <div key={label}>
                <div className={`sys mb-2 text-[10px] ${cls}`}>{label}</div>
                <ul className="space-y-2">
                  {list.slice(0, 3).map((d) => {
                    const e = entriesOnDate(d.date)[0];
                    return (
                      <li key={d.date} className="grid grid-cols-[32px_minmax(0,1fr)] gap-2">
                        <span className={`num text-[22px] ${cls}`}>{fmtNum(d.mood, 0)}</span>
                        <Link href={e ? `/write?id=${e.id}` : `/calendar?d=${d.date}`} className="min-w-0 hover:underline">
                          <span className="disp block truncate text-[16px] text-ink">{e ? entryTitle(e.body).title : "—"}</span>
                          <span className="sys block text-[9px] text-ink-3">{fmtDate(d.date, { day: "2-digit", month: "short" })}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                <div className="sys mb-1.5 mt-4 text-[9px] text-ink-3">Common threads (top 5 days)</div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
                  {threads.length ? threads.map((t) => (
                    <span key={t.kind + t.label} className={KIND_CLS[t.kind]}>{SIGIL[t.kind]}{slug(t.label)} <span className="text-ink-3">×{t.n}</span></span>
                  )) : <span className="text-ink-3">Nothing repeats.</span>}
                </div>
              </div>
            ))}
          </div>
        </Panel>

        <Panel n={n++} title="Habit × weekday" right="completion">
          {x.habitWeek.length ? (
            <>
              <div className="grid grid-cols-[100px_repeat(7,minmax(0,1fr))] gap-1 text-[10px]">
                <span />
                {"MTWTFSS".split("").map((d, i) => <span key={i} className="sys text-center text-[9px] text-ink-3">{d}</span>)}
                {x.habitWeek.map((h) => (
                  <div key={h.name} className="contents">
                    <span className="truncate self-center pr-2 capitalize text-ink">{h.name.replace(/[-_]/g, " ")}</span>
                    {h.rates.map((r, i) => (
                      <span key={i} title={r === null ? "not logged" : pct(r)} className="flex h-8 items-center justify-center tabular-nums"
                        style={r === null ? { background: "var(--color-panel-2)" } : { background: `rgb(197 224 155 / ${0.08 + r * 0.8})`, color: r > 0.55 ? "#0b100c" : "var(--color-ink-2)" }}>
                        {r === null ? "" : Math.round(r * 100)}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
              <div className="sys mt-3 text-[9px] text-ink-3">% of logged days done · last 90 days</div>
            </>
          ) : <p className="text-[12px] text-ink-3">Track habits for a few weeks to see your weekly rhythm.</p>}
        </Panel>
      </div>

      {/* ----------------------------------------------------- writing + pattern log */}
      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <Panel n={n++} title="Writing + streaks">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5">
            <Stat k="Words on good days" v={fmtNum(x.writing.good, 0)} />
            <Stat k="Words on low days" v={fmtNum(x.writing.low, 0)} />
            <Stat k="Words ↔ mood" v={x.writing.r === null ? "—" : `r ${signed(x.writing.r, 2)}`} />
            <Stat k="Longest good run" v={`${x.writing.longestGood}d`} />
          </dl>
          {x.writing.longestGood > 1 && (
            <p className="mt-4 text-[11px] text-ink-2">Mood 7+ for {x.writing.longestGood} days in a row, ending {fmtDate(x.writing.longestGoodEnd, { day: "numeric", month: "short" })}.</p>
          )}
        </Panel>

        <Panel n={n++} title="Pattern log" right={`${log.length} findings · all history`}>
          {log.length ? (
            <ul className="max-h-[340px] divide-y divide-line overflow-y-auto pr-2">
              {log.map((i) => (
                <li key={i.kind + i.title} className="grid grid-cols-[22px_minmax(0,1fr)_110px] items-center gap-3 py-2.5">
                  <span className={i.direction === "up" ? "text-data" : "text-sig"}>{i.direction === "up" ? "▲" : "▼"}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-[12px] text-ink">{i.title}</span>
                    <span className="block truncate text-[11px] text-ink-3">{i.detail}</span>
                  </span>
                  <span>
                    <Meter value={i.strength} color={i.direction === "up" ? "var(--color-data)" : "var(--color-sig)"} />
                    <span className="sys mt-1 block text-[9px] text-ink-3">{i.strength > 0.5 ? "Strong" : i.strength > 0.3 ? "Moderate" : "Weak"} · {i.n}d</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className="text-[12px] text-ink-3">No clear patterns yet.</p>}
        </Panel>
      </div>
    </>
  );
}

function Stat({ k, v, warn = false }: { k: string; v: string; warn?: boolean }) {
  return (
    <div>
      <dt className="sys text-[9px] text-ink-3">{k}</dt>
      <dd className={`num mt-1 text-[28px] ${warn ? "text-sig" : "text-data"}`}>{v}</dd>
    </div>
  );
}
