import Link from "next/link";
import { Banner, BannerStat, Empty, Meter, PageHeader, Panel } from "@/components/hud/Panel";
import { Heatmap } from "@/components/hud/Heatmap";
import { Columns } from "@/components/hud/Columns";
import { entriesOnDate, yearReview } from "@/lib/repo";
import { daysBetween, fmtDate, MONTHS, today } from "@/lib/dates";
import { entryTitle, firstPara } from "@/lib/entryText";
import { fmtNum } from "@/components/hud/viz";

export const dynamic = "force-dynamic";

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const { year: ys } = await searchParams;
  const t = today();
  const year = Number(ys) || Number(t.slice(0, 4));
  const r = yearReview(year);
  const yearDays = daysBetween(`${year}-01-01`, `${year + 1}-01-01`);
  const elapsed = year < Number(t.slice(0, 4)) ? yearDays : year > Number(t.slice(0, 4)) ? 0 : daysBetween(`${year}-01-01`, t) + 1;
  const moods = r.pixels.filter((p) => p.mood !== null);
  const avgMood = moods.length ? moods.reduce((a, p) => a + p.mood!, 0) / moods.length : null;
  const slug = (n: string) => n.replace(/\s+/g, "-").toLowerCase();

  // highlights: the two best-mood days, from different months
  const peaks: string[] = [];
  for (const p of [...moods].sort((a, b) => b.mood! - a.mood! || b.words - a.words)) {
    if (peaks.length === 2) break;
    if (!peaks.some((d) => d.slice(0, 7) === p.date.slice(0, 7))) peaks.push(p.date);
  }
  const highlights = peaks.map((d) => ({ date: d, e: entriesOnDate(d)[0] })).filter((h) => h.e);
  const monthData = Array.from({ length: 12 }, (_, i) => {
    const m = r.months.find((x) => Number(x.m) === i + 1);
    return { label: MONTHS[i][0], value: m ? m.mood : null };
  }).slice(0, year === Number(t.slice(0, 4)) ? Number(t.slice(5, 7)) : 12);

  return (
    <>
      <PageHeader
        crumb="Archive / Annual reconstruction"
        title="Year review"
        sub={`${year} · a year in signals, people and small victories.`}
        right={r.years.length > 1 ? (
          <nav className="mt-5 flex gap-2">
            {r.years.map((y) => (
              <Link key={y} href={`/review?year=${y}`} className={`sys px-2 py-0.5 text-[10px] ${y === year ? "glass text-white" : "text-sig hover:text-ink"}`}>{y}</Link>
            ))}
          </nav>
        ) : undefined}
      />

      {r.entries === 0 ? (
        <Empty href="/write" cta="Write an entry">No entries in {year}.</Empty>
      ) : (
        <>
          <Banner className="mb-6 !grid grid-cols-2 md:grid-cols-4">
            <Stat value={String(year)} label={elapsed < yearDays ? "Year to date" : "Full year"} />
            <Stat value={`${r.days} / ${elapsed}`} label="Days logged" />
            <Stat value={String(r.entries)} label="Entries" />
            <Stat value={fmtNum(avgMood)} label="Avg mood" />
          </Banner>

          <Panel n={1} title="365-day mood matrix" bodyClass="px-4 pb-4 pt-3">
            <Heatmap data={r.pixels} mode="mood" from={`${year}-01-01`} to={`${year}-12-31`} cell={16}
              legendLeft={<>{r.days} logged &nbsp;/&nbsp; {Math.max(0, elapsed - r.days)} unlogged &nbsp;/&nbsp; {yearDays - elapsed} upcoming</>} />
          </Panel>

          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <Panel n={2} title="Mood by month" bodyClass="px-4 pb-3 pt-4">
              {r.months.length ? <Columns data={monthData} height={130} /> : <p className="text-[12px] text-ink-3">No mood data.</p>}
            </Panel>
            <Panel n={3} title="Highlights">
              {highlights.length ? (
                <ul className="space-y-6 pt-1">
                  {highlights.map(({ date, e }) => (
                    <li key={date}>
                      <Link href={`/write?id=${e!.id}`} className="disp block text-[24px] uppercase text-ink hover:text-white">
                        {fmtDate(date, { day: "2-digit", month: "short" })} / {entryTitle(e!.body).title}
                      </Link>
                      <p className="mt-1 line-clamp-2 text-[12px] text-ink-2">{firstPara(entryTitle(e!.body).rest).replace(/[@!#](?=[\p{L}\p{N}])/gu, "").replace(/\b[a-z_]+:\S+/g, "").trim()}</p>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-[12px] text-ink-3">Log mood to surface your best days.</p>}
            </Panel>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <Panel n={4} title="Top people">
              <Top items={r.topPeople.slice(0, 3).map((p) => ({ k: `@${slug(p.name)}`, n: p.n, href: `/people/${encodeURIComponent(p.key)}` }))} cls="text-tok-person" />
            </Panel>
            <Panel n={5} title="Top places">
              <Top items={r.topPlaces.slice(0, 3).map((p) => ({ k: `!${slug(p.name)}`, n: p.n, href: `/places/${encodeURIComponent(p.key)}` }))} cls="text-tok-place" />
            </Panel>
            <Panel n={6} title="Top topics">
              <Top items={r.topTags.slice(0, 3).map((t) => ({ k: `#${t.name}`, n: t.n, href: `/timeline?tag=${encodeURIComponent(t.name)}&from=${year}-01-01&to=${year}-12-31` }))} cls="text-tok-tag" />
            </Panel>
          </div>

          {r.habits.length > 0 && (
            <Panel n={7} title="Habits kept" className="mt-5">
              <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
                {r.habits.map((h) => (
                  <div key={h.name}>
                    <div className="mb-1.5 flex justify-between text-[12px]"><span className="capitalize text-ink">{h.name.replace(/[-_]/g, " ")}</span><span className="text-data">{h.done} / {h.n}</span></div>
                    <Meter value={h.done} max={h.n} />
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

function Stat({ value, label }: { value: string; label: string }) {
  return <BannerStat label={<span className="order-2">{label}</span>} value={value} className="flex flex-col-reverse gap-2 [&>div:last-child]:mt-0" />;
}

function Top({ items, cls }: { items: { k: string; n: number; href: string }[]; cls: string }) {
  if (!items.length) return <p className="text-[12px] text-ink-3">Nothing yet.</p>;
  return (
    <ul className="space-y-5 pt-2">
      {items.map((i) => (
        <li key={i.href} className="grid grid-cols-[minmax(0,1fr)_auto] gap-6 text-[14px]">
          <Link href={i.href} className={`truncate hover:underline ${cls}`}>{i.k}</Link>
          <span className="tabular-nums text-data">{i.n}</span>
        </li>
      ))}
    </ul>
  );
}
