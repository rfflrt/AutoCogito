import Link from "next/link";
import type { Entry } from "@/lib/repo";
import { parse, tokenize } from "@/lib/parser";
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

/** One-line search snippet: paragraphs joined, data tokens dropped, the title not repeated. */
function tidySnippet(s: string, title: string): string {
  let out = s
    .replace(/(^|\s)[a-z][a-z0-9_]*:[^\s⟧]+/g, "$1")
    .replace(/\[[ xX]?\]\S+/g, "")
    .replace(/\s*\n+\s*/g, " · ")
    .replace(/( · )+/g, " · ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .replace(/^…?\s*·\s*|\s*·\s*…?$/g, "");
  const plain = out.replace(/[⟦⟧]/g, "");
  if (plain.toLowerCase().startsWith(title.toLowerCase())) {
    // drop the leading sentence that became the title, walking past the hit markers
    let i = 0, n = 0;
    while (i < out.length && n < title.length) { if (out[i] !== "⟦" && out[i] !== "⟧") n++; i++; }
    out = out.slice(i).replace(/^[.!?]?\s*(·\s*)?/, "");
  }
  return out || s;
}

/** Archive card: date/time line, condensed title, excerpt, token row. */
export function EntryCard({ entry, compact = false }: { entry: Entry; compact?: boolean }) {
  const { title, rest } = entryTitle(entry.body);
  // compact cards: prose only (no data-only paragraphs like "mood:8 sleep:7 [x]read"), clipped
  const prose = compact
    ? rest.split(/\n\s*\n/).filter((para) => tokenize(para).length === 0 || para.replace(/\[[ xX]?\]\s?\S+|\b[a-z][a-z0-9_]*:\S+/g, "").trim().length > 0).join("\n\n")
    : rest;
  const excerpt = compact && prose.length > 260 ? prose.slice(0, 260).replace(/\s+\S*$/, "") + "…" : prose;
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
        <div className="mt-2 line-clamp-3 max-w-3xl text-[13px] text-ink-2"><Snippet text={tidySnippet(entry.snippet, title)} /></div>
      ) : excerpt ? (
        <TagText body={excerpt} className="mt-2 max-w-3xl text-[13px] text-ink" />
      ) : null}
      <TokenRow {...entryTokens(entry)} className="mt-4" />
    </article>
  );
}
