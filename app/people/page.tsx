import Link from "next/link";
import { Empty, PageHeader } from "@/components/hud/Panel";
import { listPeople, peopleSignals } from "@/lib/repo";
import { addDays, daysBetween, fmtDate, today } from "@/lib/dates";
import { fmtNum, pad2 } from "@/components/hud/viz";

export const dynamic = "force-dynamic";
const SHOWN = 12;
const BUCKETS = 12; // two-week buckets across ~6 months

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ sort?: string; q?: string; all?: string }> }) {
  const { sort = "count", q = "", all } = await searchParams;
  const t = today();
  const from = addDays(t, -BUCKETS * 14 + 1);
  const everyone = listPeople();
  let people = everyone.filter((p) => !q || p.name.toLowerCase().includes(q.replace(/^@/, "").toLowerCase()));
  if (sort === "recent") people = [...people].sort((a, b) => (b.last ?? "").localeCompare(a.last ?? ""));
  if (sort === "name") people = [...people].sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "oldest") people = [...people].sort((a, b) => (a.last ?? "").localeCompare(b.last ?? ""));
  const sig = peopleSignals(from);
  const series = new Map<string, number[]>();
  for (const r of sig.dates) {
    const b = Math.min(BUCKETS - 1, Math.floor(daysBetween(from, r.date) / 14));
    const arr = series.get(r.key) ?? Array(BUCKETS).fill(0);
    arr[b]++;
    series.set(r.key, arr);
  }
  const seenWeek = new Set(sig.dates.filter((r) => r.date > addDays(t, -7)).map((r) => r.key)).size;
  const top = [...everyone].sort((a, b) => b.seen - a.seen)[0];
  const socialDelta = sig.social.withPeople !== null && sig.social.alone !== null ? sig.social.withPeople - sig.social.alone : null;
  const shown = all ? people : people.slice(0, SHOWN);
  const slug = (n: string) => n.replace(/\s+/g, "-").toLowerCase();

  return (
    <>
      <PageHeader crumb="Bonds / Personnel index" title="People" sub="The people who make up your world." />

      <form action="/people" className="row-fill mb-5 flex flex-wrap items-center gap-4 px-4 py-2.5">
        <input name="q" defaultValue={q} placeholder="FIND PERSON / @name" className="sys min-w-0 flex-1 bg-transparent py-1 text-[11px] text-ink outline-none placeholder:text-ink-2" />
        <span className="sys text-[10px] text-sig">{people.length} people</span>
        <span className="text-sig">/</span>
        <select name="sort" defaultValue={sort} aria-label="Sort" className="sys cursor-pointer appearance-none bg-transparent text-[10px] text-sig outline-none [&>option]:bg-panel [&>option]:text-ink">
          <option value="count">Most mentioned ▾</option>
          <option value="recent">Recently seen ▾</option>
          <option value="oldest">Longest unseen ▾</option>
          <option value="name">Name ▾</option>
        </select>
        <button className="hud-link">↵</button>
      </form>

      {everyone.length === 0 ? (
        <Empty href="/write" cta="Write an entry">No people yet. Mention someone like <span className="text-tok-person">@Ana</span>.</Empty>
      ) : (
        <>
          <div className="mb-7 grid grid-cols-2 gap-5 lg:grid-cols-4">
            <Tile value={pad2(everyone.length)} label="People recorded" />
            <Tile value={pad2(seenWeek)} label="Seen this week" />
            <Tile value={top?.name ?? "—"} label="Most present" href={top ? `/people/${encodeURIComponent(top.key)}` : undefined} />
            <Tile value={socialDelta === null ? "—" : `${socialDelta >= 0 ? "+" : "−"}${Math.abs(socialDelta).toFixed(1)}`} label="Mood on social days" />
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[860px]">
              <div className="sys grid grid-cols-[48px_minmax(0,1fr)_100px_280px_110px_90px] items-end gap-4 px-4 pb-3 text-[10px] text-sig">
                <span className="col-span-2">Person / identifier</span>
                <span className="text-center">Mentions</span>
                <span>6-month signal</span>
                <span>Last seen</span>
                <span>Mood</span>
              </div>
              <div className="space-y-2">
                {shown.map((p, i) => {
                  const s = series.get(p.key) ?? Array(BUCKETS).fill(0);
                  const max = Math.max(1, ...s);
                  const mood = sig.mood.get(p.key);
                  const since = p.last ? daysBetween(p.last, t) : null;
                  return (
                    <Link key={p.key} href={`/people/${encodeURIComponent(p.key)}`}
                      className={`group grid grid-cols-[48px_minmax(0,1fr)_100px_280px_110px_90px] items-center gap-4 px-4 py-3 transition-colors ${i === 0 && sort === "count" && !q ? "bg-[#1a241d]" : "row-fill hover:bg-[#1a241d]"}`}>
                      <span className="sys text-[12px] text-sig">{pad2(i + 1)}</span>
                      <span className="min-w-0">
                        <span className="disp block truncate text-[24px] text-ink group-hover:text-white">{p.name}</span>
                        <span className="text-[11px] text-ink-3">@{slug(p.name)}</span>
                      </span>
                      <span className="num text-center text-[26px] text-data">{p.n}</span>
                      <span className="flex h-[44px] items-end gap-[7px]" aria-label={`Mentions over 6 months: ${s.join(", ")}`}>
                        {s.map((v, j) => (
                          <span key={j} className="w-[14px]" style={{ height: `${v ? 12 + (v / max) * 88 : 4}%`, background: v ? "var(--color-data)" : "var(--color-line)" }} />
                        ))}
                      </span>
                      <span className="sys text-[10px] text-ink-2">{since === null ? "—" : since === 0 ? "Today" : since === 1 ? "Yesterday" : fmtDate(p.last!, { day: "2-digit", month: "short" }).toUpperCase()}</span>
                      <span className="num text-[20px] text-data">{fmtNum(mood ?? null)} <span className="text-ink-3 group-hover:text-sig">→</span></span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>
          {people.length > SHOWN && !all && (
            <div className="sys mt-8 flex gap-4 text-[10px]">
              <span className="text-sig">Showing {SHOWN} of {people.length}</span>
              <span className="text-sig">/</span>
              <Link href={`/people?${new URLSearchParams({ sort, q, all: "1" })}`} className="hud-link">Load all ↓</Link>
            </div>
          )}
        </>
      )}
    </>
  );
}

function Tile({ value, label, href }: { value: string; label: string; href?: string }) {
  const inner = (
    <>
      <div className="disp truncate text-[34px] uppercase text-data">{value}</div>
      <div className="sys mt-3 text-[10px] text-ink-2">{label}</div>
    </>
  );
  return href ? (
    <Link href={href} className="row-fill block px-4 py-5 hover:bg-[#1a241d]">{inner}</Link>
  ) : (
    <div className="row-fill px-4 py-5">{inner}</div>
  );
}
