import Link from "next/link";
import { ChevronLeft, ChevronRight, PenLine } from "lucide-react";
import { Empty, PageHeader, Panel } from "@/components/hud/Panel";
import { EntryCard } from "@/components/hud/EntryCard";
import { entriesOnDate, heatmapData } from "@/lib/repo";
import { MONTHS, pad, parseYmd, today } from "@/lib/dates";
import { div } from "@/components/hud/viz";

export const dynamic = "force-dynamic";

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ m?: string; d?: string }> }) {
  const sp = await searchParams;
  const t = today();
  const selected = sp.d && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : t;
  const month = sp.m && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : selected.slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const daysInMonth = new Date(y, m, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const data = new Map(heatmapData(`${month}-01`).filter((d) => d.date.startsWith(month)).map((d) => [d.date, d]));
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
  const next = m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`;
  const dayEntries = entriesOnDate(selected);

  return (
    <>
      <PageHeader title="Calendar" sub="Every day at a glance. Colour shows mood." />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel
          title={`${MONTHS[m - 1]} ${y}`}
          kicker="CAL"
          right={
            <div className="flex items-center gap-1">
              <Link href={`/calendar?m=${prev}&d=${selected}`} className="hud-btn hud-btn-ghost !px-2" aria-label="Previous month"><ChevronLeft size={14} /></Link>
              <Link href={`/calendar?d=${t}`} className="hud-label px-2 hover:text-neon">today</Link>
              <Link href={`/calendar?m=${next}&d=${selected}`} className="hud-btn hud-btn-ghost !px-2" aria-label="Next month"><ChevronRight size={14} /></Link>
            </div>
          }
        >
          <div className="grid grid-cols-7 gap-1.5">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="hud-label text-center">{d}</div>)}
            {Array.from({ length: lead }, (_, i) => <div key={`l${i}`} />)}
            {Array.from({ length: daysInMonth }, (_, i) => {
              const date = `${month}-${pad(i + 1)}`;
              const v = data.get(date);
              const isSel = date === selected;
              const isToday = date === t;
              return (
                <Link
                  key={date}
                  href={`/calendar?m=${month}&d=${date}`}
                  className={`relative flex aspect-square flex-col items-center justify-center rounded-[3px] border font-mono text-sm transition-colors ${
                    isSel ? "border-neon text-ink shadow-[0_0_12px_rgb(34_211_238/0.3)]" : "border-line text-ink-2 hover:border-line-strong"
                  } ${date > t ? "opacity-40" : ""}`}
                  style={v ? { background: v.mood !== null ? `${div((v.mood - 1) / 9)}33` : "rgba(34,211,238,0.08)" } : undefined}
                  title={v ? `${v.n} entr${v.n === 1 ? "y" : "ies"}${v.mood !== null ? ` · mood ${v.mood.toFixed(1)}` : ""}` : "no entry"}
                >
                  <span className={isToday ? "text-neon" : ""}>{i + 1}</span>
                  {v && (
                    <span className="mt-0.5 h-1 w-4 rounded-full" style={{ background: v.mood !== null ? div((v.mood - 1) / 9) : "var(--color-neon)" }} />
                  )}
                </Link>
              );
            })}
          </div>
        </Panel>

        <Panel
          title={parseYmd(selected).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          kicker="DAY"
          right={<Link href={`/write?date=${selected}`} className="hud-btn !py-1"><PenLine size={13} /> add</Link>}
        >
          {dayEntries.length ? (
            <div className="space-y-3">{dayEntries.map((e) => <EntryCard key={e.id} entry={e} />)}</div>
          ) : (
            <Empty href={`/write?date=${selected}`} cta="Log this day">No entry for this day.</Empty>
          )}
        </Panel>
      </div>
    </>
  );
}
