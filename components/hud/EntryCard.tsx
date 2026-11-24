import Link from "next/link";
import { Pencil } from "lucide-react";
import type { Entry } from "@/lib/repo";
import { fmtDate, weekday } from "@/lib/dates";
import { Snippet, TagText } from "./TagText";

export function EntryCard({ entry, compact = false }: { entry: Entry; compact?: boolean }) {
  return (
    <article className="hud-panel group p-4">
      <header className="mb-2 flex items-center gap-3">
        <div className="font-mono text-xs text-neon">{entry.date}</div>
        <div className="hud-label">{weekday(entry.date)} · {fmtDate(entry.date, { month: "long", year: "numeric" })}</div>
        <Link
          href={`/write?id=${entry.id}`}
          className="ml-auto flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider text-ink-3 opacity-60 transition-opacity hover:text-neon group-hover:opacity-100"
        >
          <Pencil size={12} /> edit
        </Link>
      </header>
      {entry.snippet ? (
        <div className="text-[15px] text-ink-2"><Snippet text={entry.snippet} /></div>
      ) : (
        <TagText body={compact && entry.body.length > 320 ? entry.body.slice(0, 320) + "…" : entry.body} className="text-[15px] text-ink" />
      )}
    </article>
  );
}
