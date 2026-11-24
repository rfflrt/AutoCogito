import Link from "next/link";
import { notFound } from "next/navigation";
import { Banner, BannerStat, PageHeader, Panel } from "@/components/hud/Panel";
import { Columns } from "@/components/hud/Columns";
import { EntryCard } from "@/components/hud/EntryCard";
import { collectionDetail, listEntries } from "@/lib/repo";
import { fmtDate } from "@/lib/dates";
import { fmtNum } from "@/components/hud/viz";
import { CollectionForm } from "../CollectionForm";

export const dynamic = "force-dynamic";

export default async function CollectionPage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<{ all?: string }> }) {
  const key = decodeURIComponent((await params).key);
  const { all } = await searchParams;
  const c = collectionDetail(key);
  if (!c) notFound();
  const { entries, total } = listEntries({ collection: key, limit: all ? 500 : 12 });
  const slug = (s: string) => s.replace(/\s+/g, "-").toLowerCase();
  const best = c.moodByDay.reduce((bi, d, i, arr) => (d.value > arr[bi].value ? i : bi), 0);

  return (
    <>
      <PageHeader crumb="Archive / Collection" title={c.name} sub={c.description || undefined} />

      <Banner className="mb-6">
        <BannerStat label="Entries" value={c.n} />
        <BannerStat label="Days" value={c.days} />
        <BannerStat label="Avg mood" value={fmtNum(c.mood)} />
        <BannerStat label="People" value={c.people} />
        <BannerStat className="ml-auto" big={false} label={c.date_from || c.date_to ? "Auto range" : "Span"}
          value={c.date_from || c.date_to
            ? `${c.date_from ? fmtDate(c.date_from, { day: "2-digit", month: "short" }) : "…"} — ${c.date_to ? fmtDate(c.date_to) : "…"}`
            : c.first ? `${fmtDate(c.first, { day: "2-digit", month: "short" })} — ${fmtDate(c.last!)}` : "—"} />
      </Banner>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5">
          <Panel n={1} title="Mood across the collection" bodyClass="px-4 pb-3 pt-4">
            {c.moodByDay.length ? (
              <Columns data={c.moodByDay.slice(-24).map((d, i, arr) => ({
                // many columns: day numbers only, with the month on the first day and on month changes
                label: arr.length > 12 && i > 0 && arr[i - 1].date.slice(0, 7) === d.date.slice(0, 7)
                  ? d.date.slice(8)
                  : fmtDate(d.date, { day: "2-digit", month: "short" }).toUpperCase(),
                value: d.value,
              }))}
                highlight={Math.max(0, best - Math.max(0, c.moodByDay.length - 24))} height={130} />
            ) : <p className="text-[12px] text-ink-3">No mood logged in these entries.</p>}
          </Panel>

          <div>
            <div className="mb-3 flex items-end">
              <h2 className="disp text-[24px] uppercase text-ink">{total} {total === 1 ? "record" : "records"}</h2>
              {total > entries.length && <Link href={`/collections/${encodeURIComponent(key)}?all=1`} className="hud-link ml-auto">Show all →</Link>}
              <Link href={`/timeline?collection=${encodeURIComponent(key)}`} className="hud-link ml-6">Open in timeline →</Link>
            </div>
            {entries.length ? (
              <div className="space-y-4">{entries.map((e) => <EntryCard key={e.id} entry={e} compact />)}</div>
            ) : (
              <div className="hud-panel px-5 py-8 text-center text-[13px] text-ink-2">
                Nothing here yet. Set a date range, or add entries from the Write screen.
              </div>
            )}
          </div>
        </div>

        <div className="min-w-0 space-y-5">
          <Panel n={2} title="Who + where">
            <List items={c.topPeople.map((p) => ({ k: `@${slug(p.name)}`, n: p.n, href: `/people/${encodeURIComponent(p.key)}`, cls: "text-tok-person" }))} />
            <div className="my-3 border-t border-line" />
            <List items={c.topPlaces.map((p) => ({ k: `!${slug(p.name)}`, n: p.n, href: `/places/${encodeURIComponent(p.key)}`, cls: "text-tok-place" }))} />
          </Panel>
          <Panel n={3} title="Topics">
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px]">
              {c.tags.length ? c.tags.map((t) => (
                <Link key={t.name} href={`/timeline?tag=${encodeURIComponent(t.name)}&collection=${encodeURIComponent(key)}`} className="text-tok-tag hover:underline">
                  #{t.name} <span className="text-ink-3">{t.n}</span>
                </Link>
              )) : <span className="text-ink-3">No topics.</span>}
            </div>
          </Panel>
          <Panel n={4} title="Edit collection">
            <CollectionForm initial={c} />
            <p className="mt-4 text-[10px] text-ink-3">{c.manual} hand-picked {c.manual === 1 ? "entry" : "entries"}.</p>
          </Panel>
        </div>
      </div>
    </>
  );
}

function List({ items }: { items: { k: string; n: number; href: string; cls: string }[] }) {
  if (!items.length) return <p className="text-[12px] text-ink-3">None.</p>;
  return (
    <ul className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-0.5 text-[13px]">
      {items.map((i) => (
        <li key={i.href} className="contents">
          <Link href={i.href} className={`truncate hover:underline ${i.cls}`}>{i.k}</Link>
          <span className="tabular-nums text-data">{i.n}</span>
        </li>
      ))}
    </ul>
  );
}
