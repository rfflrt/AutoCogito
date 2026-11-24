import Link from "next/link";
import { Empty, Meter, PageHeader, Panel } from "@/components/hud/Panel";
import { Heatmap } from "@/components/hud/Heatmap";
import { MiniArea } from "@/components/hud/Charts";
import { metricDefs, yearReview } from "@/lib/repo";
import { fmtDate, MONTHS, WEEKDAYS } from "@/lib/dates";
import { fmtNum } from "@/components/hud/viz";

export const dynamic = "force-dynamic";

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const { year: ys } = await searchParams;
  const year = Number(ys) || new Date().getFullYear();
  const r = yearReview(year);
  const defs = new Map(metricDefs().map((d) => [d.key, d]));
  const bestMonth = [...r.months].sort((a, b) => b.mood - a.mood)[0];
  const bestWd = [...r.weekdays].sort((a, b) => b.mood - a.mood)[0];
  const sum = (k: string) => r.sums.find((s) => s.key === k);

  const big: { label: string; value: string; unit?: string }[] = [
    { label: "Days logged", value: String(r.days) },
    { label: "Words written", value: r.words.toLocaleString("en-GB") },
    { label: "New people", value: String(r.newPeople) },
  ];
  if (sum("steps")) big.push({ label: "Steps walked", value: Math.round(sum("steps")!.total).toLocaleString("en-GB") });
  if (sum("workout")) big.push({ label: "Workout time", value: fmtNum(sum("workout")!.total / 60), unit: "hours" });
  if (sum("sleep")) big.push({ label: "Avg sleep", value: fmtNum(sum("sleep")!.avg), unit: "h / night" });
  if (sum("spent")) big.push({ label: "Spent", value: Math.round(sum("spent")!.total).toLocaleString("en-GB"), unit: defs.get("spent")?.unit });

  return (
    <>
      <PageHeader
        title={`${year} · in review`}
        sub="Your year, summarised."
        right={
          <div className="flex gap-1 font-mono text-xs">
            {(r.years.length ? r.years : [year]).map((y) => (
              <Link key={y} href={`/review?year=${y}`} className={`px-2 py-1 font-cond text-[12px] font-semibold uppercase tracking-wider ${y === year ? "bg-neon text-black" : "text-ink-3 hover:text-ink"}`}>{y}</Link>
            ))}
          </div>
        }
      />
      {r.entries === 0 ? (
        <Empty href="/write" cta="Write an entry">No entries in {year}.</Empty>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {big.map((b, i) => (
              <div key={b.label} className="hud-panel hud-boot p-5" style={{ animationDelay: `${i * 60}ms` }}>
                <div className="hud-label">{b.label}</div>
                <div className="mt-1 font-cond text-4xl font-semibold tabular-nums text-ink md:text-5xl">{b.value}</div>
                {b.unit && <div className="font-mono text-xs text-ink-3">{b.unit}</div>}
              </div>
            ))}
          </div>

          <Panel title="Year in pixels · mood" kicker="PX" className="mt-4">
            <Heatmap data={r.pixels} mode="mood" from={`${year}-01-01`} to={`${year}-12-31`} cell={13} />
          </Panel>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <Panel title="Your people" kicker="01">
              <Ranked items={r.topPeople.map((p) => ({ label: p.name, n: p.n, href: `/people/${encodeURIComponent(p.key)}`, cls: "text-tok-person" }))} unit="days" />
            </Panel>
            <Panel title="Your places" kicker="02">
              <Ranked items={r.topPlaces.map((p) => ({ label: p.name, n: p.n, href: `/places/${encodeURIComponent(p.key)}`, cls: "text-tok-place" }))} unit="visits" />
            </Panel>
            <Panel title="Your topics" kicker="03">
              <Ranked items={r.topTags.map((t) => ({ label: `#${t.name}`, n: t.n, href: `/timeline?tag=${encodeURIComponent(t.name)}&from=${year}-01-01&to=${year}-12-31`, cls: "text-tok-tag" }))} unit="entries" />
            </Panel>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <Panel title="Mood by month" kicker="04" className="lg:col-span-2">
              {r.months.length ? (
                <MiniArea data={r.months.map((m) => ({ label: MONTHS[Number(m.m) - 1], value: Number(m.mood.toFixed(2)) }))} height={200} unit="/10" />
              ) : <p className="text-sm text-ink-3">No mood data.</p>}
            </Panel>
            <Panel title="Highlights" kicker="05">
              <ul className="space-y-3 text-[15px]">
                {bestMonth && <li><span className="hud-label block">best month</span><span className="text-ink">{MONTHS[Number(bestMonth.m) - 1]}</span> <span className="font-mono text-xs text-ink-3">avg mood {bestMonth.mood.toFixed(1)}</span></li>}
                {bestWd && <li><span className="hud-label block">happiest weekday</span><span className="text-ink">{WEEKDAYS[bestWd.w]}</span> <span className="font-mono text-xs text-ink-3">avg {bestWd.mood.toFixed(1)}</span></li>}
                {r.bestDay && <li><span className="hud-label block">peak day</span><Link href={`/calendar?d=${r.bestDay.date}`} className="text-ink hover:text-neon">{fmtDate(r.bestDay.date)}</Link> <span className="font-mono text-xs text-ink-3">mood {r.bestDay.value}</span></li>}
                {r.habits[0] && <li><span className="hud-label block">most kept habit</span><span className="text-ink">{r.habits[0].name}</span> <span className="font-mono text-xs text-ink-3">{r.habits[0].done} days</span></li>}
              </ul>
            </Panel>
          </div>

          {r.habits.length > 0 && (
            <Panel title="Habits" kicker="06" className="mt-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {r.habits.map((h) => (
                  <div key={h.name}>
                    <div className="mb-1 flex justify-between font-mono text-xs"><span className="text-ink">{h.name}</span><span className="text-ink-3">{h.done}/{h.n} · {Math.round((h.done / h.n) * 100)}%</span></div>
                    <Meter value={h.done} max={h.n} color="#0aa2c0" />
                  </div>
                ))}
              </div>
            </Panel>
          )}
        </>
      )}
    </>
  );
}

function Ranked({ items, unit }: { items: { label: string; n: number; href: string; cls: string }[]; unit: string }) {
  if (!items.length) return <p className="text-sm text-ink-3">Nothing yet.</p>;
  return (
    <ol className="space-y-2">
      {items.map((it, i) => (
        <li key={it.href}>
          <Link href={it.href} className="flex items-baseline gap-3 hover:opacity-80">
            <span className="w-5 font-cond text-sm font-semibold text-neon">{i + 1}</span>
            <span className={`flex-1 truncate text-lg font-semibold ${it.cls}`}>{it.label}</span>
            <span className="font-mono text-xs text-ink-3">{it.n} {unit}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
