import Link from "next/link";
import { Empty, Meter, PageHeader } from "@/components/hud/Panel";
import { listPeople } from "@/lib/repo";
import { daysBetween, fmtDate, today } from "@/lib/dates";
import { Avatar } from "@/components/hud/Bits";

export const dynamic = "force-dynamic";

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ sort?: string; q?: string }> }) {
  const { sort = "count", q = "" } = await searchParams;
  const t = today();
  let people = listPeople().filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()));
  if (sort === "recent") people = [...people].sort((a, b) => (b.last ?? "").localeCompare(a.last ?? ""));
  if (sort === "name") people = [...people].sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "oldest") people = [...people].sort((a, b) => (a.last ?? "").localeCompare(b.last ?? ""));
  const max = Math.max(1, ...people.map((p) => p.n));

  return (
    <>
      <PageHeader
        title="People"
        sub={`${people.length} people in your log. Mention someone with @Name to add them.`}
        right={
          <form action="/people" className="flex gap-2">
            <input name="q" defaultValue={q} placeholder="filter…" className="hud-input !w-40" />
            <select name="sort" defaultValue={sort} className="hud-input !w-auto" aria-label="Sort">
              <option value="count">most mentioned</option>
              <option value="recent">recently seen</option>
              <option value="oldest">longest unseen</option>
              <option value="name">name</option>
            </select>
            <button className="hud-btn hud-btn-blue">Go</button>
          </form>
        }
      />
      {people.length === 0 ? (
        <Empty href="/write" cta="Write an entry">No people yet. Mention someone like <span className="text-tok-person">@Ana</span>.</Empty>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {people.map((p) => {
            const since = p.last ? daysBetween(p.last, t) : null;
            return (
              <Link key={p.key} href={`/people/${encodeURIComponent(p.key)}`} className="hud-panel group block p-4 transition-colors hover:border-line-strong">
                <div className="flex items-center gap-3">
                  <Avatar name={p.name} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-lg font-semibold text-ink group-hover:text-tok-person">{p.name}</div>
                    <div className="font-mono text-[11px] text-ink-3">
                      {since === null ? "—" : since === 0 ? "seen today" : `last seen ${since}d ago`} · since {p.first ? fmtDate(p.first, { month: "short", year: "numeric" }) : "—"}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-cond text-3xl font-semibold leading-none tabular-nums text-ink">{p.n}</div>
                    <div className="hud-label !text-[9px]">mentions</div>
                  </div>
                </div>
                <div className="mt-3"><Meter value={p.n} max={max} /></div>
                {p.notes && <p className="mt-2 line-clamp-2 text-sm text-ink-2">{p.notes}</p>}
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
