import Link from "next/link";
import { notFound } from "next/navigation";
import { Banner, BannerStat, PageHeader, Panel } from "@/components/hud/Panel";
import { Columns, lastMonths } from "@/components/hud/Columns";
import { NotesEditor } from "@/components/hud/NotesEditor";
import { RenameEntity } from "@/components/hud/RenameEntity";
import { PlaceMap } from "@/components/hud/PlaceMap";
import { TagText, TokenRow } from "@/components/hud/TagText";
import { entryTokens } from "@/components/hud/EntryCard";
import { listEntries, listPlaces, placeDetail } from "@/lib/repo";
import { daysBetween, fmtDate, today } from "@/lib/dates";
import { entryTime, entryTitle, firstPara } from "@/lib/entryText";
import { fmtNum } from "@/components/hud/viz";

export const dynamic = "force-dynamic";

export default async function PlacePage({ params }: { params: Promise<{ key: string }> }) {
  const key = decodeURIComponent((await params).key);
  const p = placeDetail(key);
  if (!p) notFound();
  const t = today();
  const { entries, total } = listEntries({ place: key, limit: 1 });
  const latest = entries[0];
  const rank = listPlaces().sort((a, b) => b.n - a.n).findIndex((x) => x.key === key) + 1;
  const file = String(rank).padStart(3, "0");
  const since = p.last ? daysBetween(p.last, t) : null;
  const slug = (n: string) => n.replace(/\s+/g, "-").toLowerCase();
  const moodDelta = p.mood.v !== null && p.overallMood !== null ? p.mood.v - p.overallMood : null;
  const months = lastMonths(p.monthly, t.slice(0, 7));

  return (
    <>
      <PageHeader
        crumb={`Spatial / Location file ${file}`}
        title={p.name}
        sub={<>{p.name}{p.first && <> · first visit {fmtDate(p.first, { day: "numeric", month: "long", year: "numeric" })}</>}</>}
        right={<RenameEntity kind="place" entityKey={key} name={p.name} mentions={p.n} />}
      />

      <Banner className="mb-6">
        <div className="min-w-[200px]">
          <div className="sys text-[11px] text-ink">!{slug(p.name)} &nbsp;/&nbsp; Place {file}</div>
          <div className="disp mt-1.5 text-[30px] uppercase text-white">{p.n} visits</div>
        </div>
        <div className="flex items-center gap-5">
          <span className="num text-[44px] text-white">{fmtNum(p.mood.v)}</span>
          <span className="sys text-[10px] leading-relaxed text-ink">
            Avg mood here
            {moodDelta !== null && <><br /><span className="text-white/70">{moodDelta >= 0 ? "+" : "−"}{Math.abs(moodDelta).toFixed(1)} vs your average</span></>}
          </span>
        </div>
        <BannerStat
          className="ml-auto"
          big={false}
          label="Last visit"
          value={since === null ? "—" : `${since === 0 ? "Today" : since === 1 ? "Yesterday" : fmtDate(p.last!, { day: "2-digit", month: "short" })}${latest && since === 0 ? ` / ${entryTime(latest.created_at)}` : ""}`}
        />
      </Banner>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_390px]">
        <Panel n={1} title={`Visits per month — ${t.slice(0, 4)}`} bodyClass="px-4 pb-3 pt-5">
          <Columns data={months} digits={0} />
        </Panel>
        <Panel n={2} title="People here">
          {p.people.length ? (
            <ul className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-8 gap-y-0.5 text-[13px]">
              {p.people.slice(0, 6).map((x) => (
                <li key={x.key} className="contents">
                  <Link href={`/people/${encodeURIComponent(x.key)}`} className="truncate text-tok-person hover:underline">@{slug(x.name)}</Link>
                  <span className="text-data">{String(x.n).padStart(2, "0")} VISITS</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-[12px] text-ink-3">Always alone here.</p>}
          {p.people[0] && <p className="mt-6 text-[11px] text-ink-2">Most often: {p.people[0].name}</p>}
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <Panel n={3} title="Location notes">
          <NotesEditor endpoint={`/api/places/${encodeURIComponent(key)}`} initial={p.notes} placeholder="Address, what it's like, what to order…" />
        </Panel>
        <Panel n={4} title="Coordinates" bodyClass="p-4">
          <div className="num text-[30px] text-data">
            {p.lat !== null && p.lng !== null ? (
              <>{Math.abs(p.lat).toFixed(4)}° {p.lat >= 0 ? "N" : "S"} &nbsp; {Math.abs(p.lng).toFixed(4)}° {p.lng >= 0 ? "E" : "W"}</>
            ) : <span className="text-ink-3">Not pinned</span>}
          </div>
          <div className="mt-4"><PlaceMap places={[p]} editKey={key} height={190} /></div>
        </Panel>
      </div>

      {latest && (
        <Panel n={5} title="Latest visit" className="mt-5" right={total > 1 ? <Link href={`/timeline?place=${encodeURIComponent(key)}`} className="hud-link">All {total} →</Link> : undefined}>
          <Link href={`/write?id=${latest.id}`} className="disp block text-[24px] uppercase text-ink hover:text-white">
            {fmtDate(latest.date, { day: "2-digit", month: "short", year: "numeric" })} / {entryTitle(latest.body).title}
          </Link>
          <TagText body={`“${firstPara(entryTitle(latest.body).rest || latest.body).trim()}”`} className="mt-2 text-[13px] text-ink" />
          <TokenRow {...entryTokens(latest)} places={[]} className="mt-4 !text-[11px]" />
        </Panel>
      )}
    </>
  );
}
