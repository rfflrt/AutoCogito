import Link from "next/link";
import { PageHeader, Panel } from "@/components/hud/Panel";
import { CORE, STATE } from "@/components/hud/Magi";
import { fmtNum } from "@/components/hud/viz";
import { bondWeeks, computeMagi, magiDays, type CheckState, type MagiSystem } from "@/lib/magi";
import { regulars } from "@/lib/repo";
import { fmtDate } from "@/lib/dates";

export const dynamic = "force-dynamic";

const CHECK: Record<CheckState, { color: string; word: string }> = {
  alert: { color: STATE.alert.color, word: "Alert" },
  watch: { color: STATE.watch.color, word: "Watch" },
  pass: { color: STATE.nominal.color, word: "Pass" },
  skip: { color: STATE.nodata.color, word: "Not checked" },
};

const day = (d: string) => fmtDate(d, { weekday: "short", day: "2-digit", month: "short" });

/** Every rule a core checks, what it saw and whether it fired. */
function Checks({ s }: { s: MagiSystem }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[12px]">
        <thead className="sys text-[9px] text-ink-3">
          <tr className="border-b border-line">
            <th className="py-2 pr-4 font-normal">Check</th>
            <th className="py-2 pr-4 font-normal">Rule</th>
            <th className="py-2 pr-4 font-normal">What it saw</th>
            <th className="py-2 font-normal">Result</th>
          </tr>
        </thead>
        <tbody>
          {s.checks.map((c) => (
            <tr key={c.label} className="border-b border-line/60 align-top">
              <td className="py-2.5 pr-4 text-ink">{c.label}</td>
              <td className="py-2.5 pr-4 leading-snug text-ink-2">{c.rule}</td>
              <td className="py-2.5 pr-4 tabular-nums text-ink">{c.value}</td>
              <td className="sys py-2.5 text-[10px] whitespace-nowrap" style={{ color: CHECK[c.state].color }}>{CHECK[c.state].word}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="sys mt-4 text-[9px] text-ink-3">The core says</div>
      <ul className="mt-1 list-disc pl-5 text-[12px] leading-relaxed text-ink-2">
        {s.reasons.map((r) => <li key={r}>{r}</li>)}
      </ul>
    </div>
  );
}

type Days = ReturnType<typeof magiDays>;
type Col = { key: keyof Days[number]["v"]; label: string; fmt?: (v: number) => string };

/** Last 30 days of the metrics a core reads, with the 7-day window and the baseline averaged at the bottom. */
function DayTable({ days, cols, active = false }: { days: Days; cols: Col[]; active?: boolean }) {
  const mean = (rows: Days, k: Col["key"]) => {
    const xs = rows.map((d) => d.v[k]).filter((v): v is number => v !== null);
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  };
  const recent = days.filter((d) => d.recent);
  const base = days.filter((d) => !d.recent);
  const shown = days.filter((d) => d.recent || cols.some((c) => d.v[c.key] !== null));
  const show = (c: Col, v: number | null) => (v === null ? "·" : c.fmt ? c.fmt(v) : fmtNum(v));
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-right text-[12px] tabular-nums">
        <thead className="sys text-[9px] text-ink-3">
          <tr className="border-b border-line">
            <th className="py-1.5 text-left font-normal">Day</th>
            {cols.map((c) => <th key={c.key} className="py-1.5 pl-4 font-normal">{c.label}</th>)}
            {active && <th className="py-1.5 pl-4 font-normal">Active</th>}
          </tr>
        </thead>
        <tbody>
          {shown.map((d, i) => (
            <tr key={d.date} className={`${d.recent ? "bg-[#1a241d]" : ""} ${!d.recent && shown[i - 1]?.recent ? "border-t border-line-strong" : ""}`}>
              <td className="py-1 text-left text-ink-2"><Link href={`/write?date=${d.date}`} className="hover:text-sig">{day(d.date)}</Link></td>
              {cols.map((c) => <td key={c.key} className={`py-1 pl-4 ${d.v[c.key] === null ? "text-ink-3" : "text-ink"}`}>{show(c, d.v[c.key])}</td>)}
              {active && <td className={`py-1 pl-4 ${d.active ? "text-data" : "text-ink-3"}`}>{d.recent ? (d.active ? "yes" : "·") : ""}</td>}
            </tr>
          ))}
        </tbody>
        <tfoot className="text-ink">
          <tr className="border-t border-line-strong">
            <td className="sys py-1.5 text-left text-[9px] text-data">7-day avg</td>
            {cols.map((c) => <td key={c.key} className="py-1.5 pl-4 text-data">{show(c, mean(recent, c.key))}</td>)}
            {active && <td className="py-1.5 pl-4 text-data">{recent.filter((d) => d.active).length}/7</td>}
          </tr>
          <tr>
            <td className="sys py-1 text-left text-[9px] text-ink-2">Baseline (days 8–30)</td>
            {cols.map((c) => <td key={c.key} className="py-1 pl-4 text-ink-2">{show(c, mean(base, c.key))}</td>)}
            {active && <td />}
          </tr>
        </tfoot>
      </table>
      <p className="mt-2 text-[10px] text-ink-3">Shaded rows are the 7-day window. Days with nothing logged are left out of the baseline.</p>
    </div>
  );
}

function Weeks() {
  const weeks = bondWeeks();
  return (
    <table className="w-full text-right text-[12px] tabular-nums">
      <thead className="sys text-[9px] text-ink-3">
        <tr className="border-b border-line">
          <th className="py-1.5 text-left font-normal">Week</th>
          <th className="py-1.5 pl-4 font-normal">People</th>
          <th className="py-1.5 pl-4 font-normal">Moments</th>
        </tr>
      </thead>
      <tbody>
        {weeks.map((w, i) => (
          <tr key={w.to} className={i === 0 ? "bg-[#1a241d]" : ""}>
            <td className="py-1 text-left text-ink-2">{i === 0 ? "This week" : `${fmtDate(w.from, { day: "2-digit", month: "short" })} – ${fmtDate(w.to, { day: "2-digit", month: "short" })}`}</td>
            <td className="py-1 pl-4 text-ink">{w.people}</td>
            <td className="py-1 pl-4 text-ink">{w.moments}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t border-line-strong">
          <td className="sys py-1.5 text-left text-[9px] text-ink-2">Baseline (3 weeks before)</td>
          <td className="py-1.5 pl-4 text-ink-2">{fmtNum(weeks.slice(1).reduce((a, w) => a + w.people, 0) / 3)}</td>
          <td className="py-1.5 pl-4 text-ink-2">{fmtNum(weeks.slice(1).reduce((a, w) => a + w.moments, 0) / 3)}</td>
        </tr>
      </tfoot>
    </table>
  );
}

/** Every regular, overdue first: how long it has been, against how long it may be. */
function Regulars() {
  const rs = regulars().sort((a, b) => Number(b.overdue) - Number(a.overdue) || b.since / b.dueAt - a.since / a.dueAt);
  if (!rs.length) return <p className="text-[12px] text-ink-2">No regulars yet: no one has been seen with @Name on 4+ days in the last 90.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-right text-[12px] tabular-nums">
        <thead className="sys text-[9px] text-ink-3">
          <tr className="border-b border-line">
            <th className="py-1.5 text-left font-normal">Person</th>
            <th className="py-1.5 pl-4 font-normal">Days in 90</th>
            <th className="py-1.5 pl-4 font-normal">Usual gap</th>
            <th className="py-1.5 pl-4 font-normal">Last seen</th>
            <th className="py-1.5 pl-4 font-normal">Days since</th>
            <th className="py-1.5 pl-4 font-normal">Overdue at</th>
            <th className="py-1.5 pl-4 text-left font-normal">Status</th>
          </tr>
        </thead>
        <tbody>
          {rs.map((p) => {
            const near = !p.overdue && p.since >= p.dueAt * 0.75;
            return (
              <tr key={p.key} className={p.overdue ? "bg-[#241a12]" : ""}>
                <td className="py-1 text-left"><Link href={`/people/${p.key}`} className="text-tok-person hover:underline">{p.name}</Link>{p.close && <span className="sys ml-2 text-[9px] text-ink-3">close</span>}</td>
                <td className="py-1 pl-4 text-ink">{p.days}</td>
                <td className="py-1 pl-4 text-ink-2">{p.avgGap}d</td>
                <td className="py-1 pl-4 text-ink-2">{fmtDate(p.last, { day: "2-digit", month: "short" })}</td>
                <td className="py-1 pl-4 text-ink">{p.since}d</td>
                <td className="py-1 pl-4 text-ink-2">{p.dueAt}d</td>
                <td className="sys py-1 pl-4 text-left text-[10px]" style={{ color: p.overdue ? STATE.watch.color : near ? STATE.nodata.color : STATE.nominal.color }}>
                  {p.overdue ? `Overdue +${p.since - p.dueAt}d` : near ? `Due in ${p.dueAt - p.since}d` : "OK"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-[10px] text-ink-3">Usual gap: the average spacing between the days you saw them, within the last 90. Overdue at: twice that, never less than 14 days.</p>
    </div>
  );
}

export default async function SchismPage() {
  const magi = computeMagi();
  const days = magiDays();
  const by = Object.fromEntries(magi.systems.map((s) => [s.id, s])) as Record<MagiSystem["id"], MagiSystem>;
  const head = (s: MagiSystem) => (
    <span className="sys text-[10px]" style={{ color: STATE[s.verdict].color }}>{STATE[s.verdict].word}</span>
  );
  const title = (s: MagiSystem) => `${CORE[s.id].name} · ${s.name}`;

  return (
    <>
      <PageHeader crumb="Dashboard / SCHISM" title="Triggers"
        sub={<>Every rule the three cores check, what each one saw this time, and whether it fired. The numbers underneath are the data the rules read. <Link href="/" className="hud-link">← Dashboard</Link></>} />

      <div className="grid gap-5">
        <Panel n={1} title={title(by.mind)} right={head(by.mind)}>
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Checks s={by.mind} />
            <DayTable days={days} cols={[{ key: "mood", label: "Mood" }, { key: "energy", label: "Energy" }, { key: "stress", label: "Stress" }]} />
          </div>
        </Panel>

        <Panel n={2} title={title(by.body)} right={head(by.body)}>
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Checks s={by.body} />
            <DayTable active days={days} cols={[
              { key: "sleep", label: "Sleep", fmt: (v) => `${fmtNum(v)}h` },
              { key: "steps", label: "Steps", fmt: (v) => fmtNum(Math.round(v)) },
              { key: "workout", label: "Workout" },
            ]} />
          </div>
        </Panel>

        <Panel n={3} title={title(by.bonds)} right={head(by.bonds)}>
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <Checks s={by.bonds} />
            <Weeks />
          </div>
          <div className="sys mt-6 mb-2 text-[9px] text-ink-3">Regulars</div>
          <Regulars />
        </Panel>
      </div>
    </>
  );
}
