import Link from "next/link";
import { PageHeader, Panel } from "@/components/hud/Panel";
import { listCollections } from "@/lib/repo";
import { fmtDate } from "@/lib/dates";
import { fmtNum, pad2 } from "@/components/hud/viz";
import { CollectionForm } from "./CollectionForm";

export const dynamic = "force-dynamic";

const span = (a: string | null, b: string | null) =>
  !a ? "No entries yet" : a === b ? fmtDate(a) : `${fmtDate(a, { day: "2-digit", month: "short" })} — ${fmtDate(b!)}`;

export default async function CollectionsPage() {
  const cols = listCollections();
  return (
    <>
      <PageHeader crumb="Archive / Collections" title="Collections" sub="Trips, projects, chapters. Group the days that belong together." />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {cols.length ? (
            <div className="grid gap-4 md:grid-cols-2">
              {cols.map((c, i) => (
                <Link key={c.key} href={`/collections/${encodeURIComponent(c.key)}`} className="hud-panel group block px-4 pb-4 transition-colors hover:border-sig">
                  <div className="flex items-center gap-3 border-b border-line py-3">
                    <span className="sys text-[11px] text-sig">{pad2(i + 1)}</span>
                    <span className="sys text-[10px] text-ink-3">{span(c.first, c.last)}</span>
                    {(c.date_from || c.date_to) && <span className="sys ml-auto text-[9px] text-warn">Auto range</span>}
                  </div>
                  <h2 className="disp mt-4 text-[28px] text-ink group-hover:text-white">{c.name}</h2>
                  {c.description && <p className="mt-1 line-clamp-2 text-[12px] text-ink-2">{c.description}</p>}
                  <dl className="mt-5 grid grid-cols-4 gap-3">
                    {[["Entries", c.n], ["Days", c.days], ["People", c.people], ["Mood", fmtNum(c.mood)]].map(([k, v]) => (
                      <div key={k as string}>
                        <dt className="sys text-[9px] text-ink-3">{k}</dt>
                        <dd className="num mt-1 text-[24px] text-data">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </Link>
              ))}
            </div>
          ) : (
            <div className="hud-panel px-5 py-10 text-center text-[13px] text-ink-2">
              No collections yet. Create one for a trip, a project or a season of your life.
            </div>
          )}
        </div>
        <Panel n={1} title="New collection" className="h-fit">
          <CollectionForm />
        </Panel>
      </div>
    </>
  );
}
