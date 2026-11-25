import Link from "next/link";
import { notFound } from "next/navigation";
import { Banner, BannerStat, PageHeader, Panel } from "@/components/hud/Panel";
import { Columns, lastMonths } from "@/components/hud/Columns";
import { NotesEditor } from "@/components/hud/NotesEditor";
import { RenameEntity } from "@/components/hud/RenameEntity";
import { TagText } from "@/components/hud/TagText";
import { listEntries, listPeople, personDetail } from "@/lib/repo";
import { daysBetween, fmtDate, today } from "@/lib/dates";
import { entryTime, entryTitle, firstPara } from "@/lib/entryText";
import { fmtNum } from "@/components/hud/viz";

export const dynamic = "force-dynamic";

export default async function PersonPage({ params }: { params: Promise<{ key: string }> }) {
  const key = decodeURIComponent((await params).key);
  const p = personDetail(key);
  if (!p) notFound();
  const t = today();
  const { entries, total } = listEntries({ person: key, limit: 1 });
  const latest = entries[0];
  const rank = listPeople().sort((a, b) => b.n - a.n).findIndex((x) => x.key === key) + 1;
  const file = String(rank).padStart(3, "0");
  const since = p.last ? daysBetween(p.last, t) : null;
  const slug = (n: string) => n.replace(/\s+/g, "-").toLowerCase();
  const moodDelta = p.mood.v !== null && p.overallMood !== null ? p.mood.v - p.overallMood : null;

  return (
    <>
      <PageHeader
        crumb={`Bonds / Personnel file ${file}`}
        title={p.name}
        sub={<>{p.name}{p.first && <> · first recorded {fmtDate(p.first, { day: "numeric", month: "long", year: "numeric" })}</>}</>}
        right={<RenameEntity kind="person" entityKey={key} name={p.name} mentions={p.n} />}
      />

      <Banner className="mb-6">
        <div className="min-w-[200px]">
          <div className="sys text-[11px] text-ink">@{slug(p.name)} &nbsp;/&nbsp; Personnel {file}</div>
          <div className="disp mt-1.5 text-[30px] uppercase text-white">Seen {p.seen}×</div>
          {p.n > p.seen && <div className="sys mt-1 text-[10px] text-ink-2">+{p.n - p.seen} {p.n - p.seen === 1 ? "mention" : "mentions"} (~{slug(p.name)})</div>}
        </div>
        <div className="flex items-center gap-5">
          <span className="num text-[44px] text-white">{fmtNum(p.mood.v)}</span>
          <span className="sys text-[10px] leading-relaxed text-ink">
            Avg mood together
            {moodDelta !== null && <><br /><span className="text-white/70">{moodDelta >= 0 ? "+" : "−"}{Math.abs(moodDelta).toFixed(1)} vs your average</span></>}
          </span>
        </div>
        <BannerStat
          className="ml-auto"
          big={false}
          label="Last contact"
          value={since === null ? "—" : `${since === 0 ? "Today" : since === 1 ? "Yesterday" : fmtDate(p.last!, { day: "2-digit", month: "short" })}${latest && since === 0 ? ` / ${entryTime(latest.created_at)}` : ""}`}
        />
      </Banner>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_390px]">
        <Panel n={1} title="Mentions per month" bodyClass="px-4 pb-3 pt-5">
          <Columns data={lastMonths(p.monthly, t.slice(0, 7))} digits={0} />
        </Panel>
        <Panel n={2} title="Often with">
          {p.withPeople.length ? (
            <ul className="space-y-5 pt-1">
              {p.withPeople.slice(0, 3).map((x) => (
                <li key={x.key}>
                  <Link href={`/people/${encodeURIComponent(x.key)}`} className="disp text-[24px] text-data hover:text-white">@{slug(x.name)}</Link>
                  <div className="sys mt-1 text-[10px] text-ink-2">{x.n} shared {x.n === 1 ? "entry" : "entries"}</div>
                </li>
              ))}
            </ul>
          ) : <p className="text-[12px] text-ink-3">Never mentioned in the same paragraph as anyone else.</p>}
          <p className="mt-6 text-[10px] text-ink-3">Based on co-mentions, not contacts.</p>
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_390px]">
        <div className="min-w-0 space-y-5">
          <div className="grid gap-5 md:grid-cols-2">
            <Panel n={3} title="Places together">
              <Ranked items={p.atPlaces.slice(0, 6).map((x) => ({ k: `!${slug(x.name)}`, n: x.n, href: `/places/${encodeURIComponent(x.key)}` }))} cls="text-tok-place" />
            </Panel>
            <Panel n={4} title="Shared topics">
              <Ranked items={p.tags.slice(0, 6).map((x) => ({ k: `#${x.name}`, n: x.n, href: `/timeline?tag=${encodeURIComponent(x.name)}&person=${encodeURIComponent(key)}` }))} cls="text-tok-tag" />
            </Panel>
          </div>
          {latest && (
            <Panel n={6} title="Latest shared record" right={total > 1 ? <Link href={`/timeline?person=${encodeURIComponent(key)}`} className="hud-link">All {total} →</Link> : undefined}>
              <Link href={`/write?id=${latest.id}`} className="disp block text-[24px] uppercase text-ink hover:text-white">
                {fmtDate(latest.date, { day: "2-digit", month: "short" })} / {entryTitle(latest.body).title}
              </Link>
              <TagText body={`“${firstPara(entryTitle(latest.body).rest || latest.body).trim()}”`} className="mt-2 text-[13px] text-ink" />
            </Panel>
          )}
        </div>
        <Panel n={5} title="Private notes">
          <NotesEditor endpoint={`/api/people/${encodeURIComponent(key)}`} initial={p.notes} />
        </Panel>
      </div>
    </>
  );
}

function Ranked({ items, cls }: { items: { k: string; n: number; href: string }[]; cls: string }) {
  if (!items.length) return <p className="text-[12px] text-ink-3">Nothing yet.</p>;
  return (
    <ul className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-8 gap-y-0.5 text-[13px]">
      {items.map((i) => (
        <li key={i.href} className="contents">
          <Link href={i.href} className={`truncate hover:underline ${cls}`}>{i.k}</Link>
          <span className="text-right tabular-nums text-data">{String(i.n).padStart(2, "0")}</span>
        </li>
      ))}
    </ul>
  );
}
