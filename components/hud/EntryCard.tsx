import Link from "next/link";
import type { Entry } from "@/lib/repo";
import { parse } from "@/lib/parser";
import { fmtDate } from "@/lib/dates";
import { entryTime, entryTitle } from "@/lib/entryText";
import { fmtNum } from "./viz";
import { Snippet, TagText, TokenRow } from "./TagText";

/** Metrics worth echoing in the token row, in this order. */
const SHOWN = ["mood"];

export function entryTokens(e: Entry) {
  const p = parse(e.body);
  return {
    people: e.people, places: e.places, tags: e.tags,
    metrics: p.metrics.filter((m) => SHOWN.includes(m.key) && m.value !== null).map((m) => ({ key: m.key, value: fmtNum(m.value) })),
  };
}

/** Archive card: date/time line, condensed title, excerpt, token row. */
export function EntryCard({ entry, compact = false }: { entry: Entry; compact?: boolean }) {
  const { title, rest } = entryTitle(entry.body);
  const excerpt = compact && rest.length > 260 ? rest.slice(0, 260) + "…" : rest;
  return (
    <article className="hud-panel group px-4 pb-4">
      <header className="flex items-center gap-3 border-b border-line py-3">
        <span className="sys text-[12px] text-sig">
          {fmtDate(entry.date, { day: "2-digit", month: "short", year: "numeric" }).toUpperCase()} / {entryTime(entry.created_at)}
        </span>
        <Link href={`/write?id=${entry.id}`} className="hud-link ml-auto opacity-0 transition-opacity focus:opacity-100 group-hover:opacity-100">
          Edit →
        </Link>
      </header>
      <h3 className="disp mt-4 text-[26px] text-ink">{title}</h3>
      {entry.snippet ? (
        <div className="mt-2 text-[13px] text-ink-2"><Snippet text={entry.snippet} /></div>
      ) : excerpt ? (
        <TagText body={excerpt} className="mt-2 max-w-3xl text-[13px] text-ink" />
      ) : null}
      <TokenRow {...entryTokens(entry)} className="mt-4" />
    </article>
  );
}
