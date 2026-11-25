/**
 * AutoCogito entry parser.
 *
 * Syntax inside free text:
 *   @Name          person you were with   (@Joao-Silva -> "Joao Silva")
 *   ~Name          person only mentioned  (talked/wrote about, not seen)
 *   !Place         place       (!Lisbon-Cafe -> "Lisbon Cafe")
 *   #tag           tag
 *   key:value      metric      (mood:8, sleep:7.5h, spent:12,50, workout:run)
 *   [x]habit       habit done  ([ ]habit = missed)
 *
 * Paragraphs (blocks separated by a blank line) matter: people, places and tags
 * are only linked to each other when they appear in the same paragraph.
 */

export type TokenType = "person" | "place" | "tag" | "metric" | "habit";

export interface Token {
  type: TokenType;
  start: number;
  end: number;
  raw: string;
  /** normalized lookup key (lowercase, hyphenated) */
  key: string;
  /** display name for people/places/tags/habits */
  name: string;
  /** numeric metric value, or 1/0 for habits */
  value?: number;
  /** text value for non-numeric metrics */
  text?: string;
  /** people only: true for @Name (you were with them), false for ~Name (just mentioned) */
  seen?: boolean;
  /** 0-based paragraph index (paragraphs are separated by blank lines) */
  para: number;
}

export type MentionKind = "person" | "place" | "tag";

export interface Parsed {
  /** seen = at least one @Name in the entry; only ~Name means just mentioned */
  people: { key: string; name: string; seen: boolean }[];
  places: { key: string; name: string }[];
  tags: string[];
  metrics: { key: string; value: number | null; text: string | null }[];
  habits: { key: string; done: boolean }[];
  /** every person/place/tag with the paragraph it appears in (deduped).
   *  seen is false only for a person cited with ~Name and never @Name in that paragraph. */
  mentions: { kind: MentionKind; key: string; para: number; seen: boolean }[];
}

const PARA_BREAK = /\n[ \t]*\n\s*/g;

/** Start offsets of each paragraph in `body`. */
export function paragraphStarts(body: string): number[] {
  const starts = [0];
  for (const m of body.matchAll(PARA_BREAK)) starts.push(m.index! + m[0].length);
  return starts;
}

function paraOf(starts: number[], pos: number): number {
  let lo = 0, hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= pos) lo = mid; else hi = mid - 1;
  }
  return lo;
}

const NAME = "[\\p{L}\\p{N}][\\p{L}\\p{N}_\\-]*";
const TOKEN_RE = new RegExp(
  "(?<![\\p{L}\\p{N}_@!#~:\\]])(?:" +
    `([@~])(${NAME})` + // 1,2 person (@ seen, ~ mentioned)
    `|(!)(${NAME})` + // 3,4 place
    `|(#)(${NAME})` + // 5,6 tag
    `|\\[( |x|X)\\] ?(${NAME})` + // 7,8 habit
    `|([a-z][a-z0-9_]*):(?:(-?\\d+(?:[.,]\\d+)?)(?:min|km|kg|ml|h|m|l|k|x|%|€|\\$|£)?(?![\\p{L}\\p{N}])|(\\p{L}[\\p{L}\\p{N}_\\-]*))` + // 9,10,11 metric
    ")",
  "gu",
);

const trimName = (s: string) => s.replace(/[-_]+$/u, "");
export const toKey = (s: string) => trimName(s).normalize("NFC").toLowerCase();
export const toDisplay = (s: string) => trimName(s).replace(/[-_]+/g, " ");

export function tokenize(body: string): Token[] {
  const tokens: Token[] = [];
  const starts = paragraphStarts(body);
  for (const m of body.matchAll(TOKEN_RE)) {
    const start = m.index!;
    const raw = m[0];
    const end = start + raw.length;
    const para = paraOf(starts, start);
    if (m[1]) {
      // ~ must be followed by a letter, so "~30 min" or "~5km" stay plain text
      if (m[1] === "~" && !/^\p{L}/u.test(m[2])) continue;
      tokens.push({ type: "person", start, end, raw, para, key: toKey(m[2]), name: toDisplay(m[2]), seen: m[1] === "@" });
    } else if (m[3]) {
      tokens.push({ type: "place", start, end, raw, para, key: toKey(m[4]), name: toDisplay(m[4]) });
    } else if (m[5]) {
      const k = toKey(m[6]);
      tokens.push({ type: "tag", start, end, raw, para, key: k, name: k });
    } else if (m[7] !== undefined) {
      const k = toKey(m[8]);
      tokens.push({ type: "habit", start, end, raw, para, key: k, name: toDisplay(m[8]), value: m[7] === " " ? 0 : 1 });
    } else if (m[9]) {
      const key = m[9];
      if (m[10] !== undefined) {
        tokens.push({ type: "metric", start, end, raw, para, key, name: key, value: Number(m[10].replace(",", ".")) });
      } else {
        tokens.push({ type: "metric", start, end, raw, para, key, name: key, text: m[11] });
      }
    }
  }
  return tokens;
}

export function parse(body: string): Parsed {
  const tokens = tokenize(body);
  const people = new Map<string, { name: string; seen: boolean }>();
  const places = new Map<string, string>();
  const tags = new Set<string>();
  const metrics = new Map<string, { value: number | null; text: string | null }>();
  const habits = new Map<string, boolean>();
  const mentions = new Map<string, { kind: MentionKind; key: string; para: number; seen: boolean }>();
  for (const t of tokens) {
    if (t.type === "person" || t.type === "place" || t.type === "tag") {
      const id = `${t.type}|${t.key}|${t.para}`;
      const seen = t.type !== "person" || !!t.seen;
      const cur = mentions.get(id);
      if (!cur) mentions.set(id, { kind: t.type, key: t.key, para: t.para, seen });
      else if (seen) cur.seen = true;
    }
    if (t.type === "person") {
      const cur = people.get(t.key);
      if (!cur) people.set(t.key, { name: t.name, seen: !!t.seen });
      else if (t.seen) cur.seen = true;
    }
    if (t.type === "place" && !places.has(t.key)) places.set(t.key, t.name);
    if (t.type === "tag") tags.add(t.key);
    // last occurrence wins for metrics/habits
    if (t.type === "metric") metrics.set(t.key, { value: t.value ?? null, text: t.text ?? null });
    if (t.type === "habit") habits.set(t.key, t.value === 1);
  }
  return {
    people: [...people].map(([key, v]) => ({ key, ...v })),
    places: [...places].map(([key, name]) => ({ key, name })),
    tags: [...tags],
    metrics: [...metrics].map(([key, v]) => ({ key, ...v })),
    habits: [...habits].map(([key, done]) => ({ key, done })),
    mentions: [...mentions.values()],
  };
}

/** Split text into plain + token segments for highlighting. */
export function segments(body: string): ({ text: string; token?: Token })[] {
  const out: { text: string; token?: Token }[] = [];
  let i = 0;
  for (const t of tokenize(body)) {
    if (t.start > i) out.push({ text: body.slice(i, t.start) });
    out.push({ text: t.raw, token: t });
    i = t.end;
  }
  if (i < body.length) out.push({ text: body.slice(i) });
  return out;
}

/** Set (or insert) a metric token like `mood:8` in a body. */
export function setMetric(body: string, key: string, value: number | string | null): string {
  const existing = tokenize(body).filter((t) => t.type === "metric" && t.key === key);
  if (value === null || value === "") {
    let out = body;
    for (const t of existing.reverse()) out = out.slice(0, t.start) + out.slice(t.end);
    return out.replace(/[ \t]{2,}/g, " ").replace(/[ \t]+$/gm, "");
  }
  const tok = `${key}:${value}`;
  if (existing.length) {
    const t = existing[existing.length - 1];
    return body.slice(0, t.start) + tok + body.slice(t.end);
  }
  return appendToken(body, tok);
}

/** Set a habit token `[x]name` / `[ ]name`. */
export function setHabit(body: string, key: string, done: boolean | null): string {
  const existing = tokenize(body).filter((t) => t.type === "habit" && t.key === key);
  if (done === null) {
    let out = body;
    for (const t of existing.reverse()) out = out.slice(0, t.start) + out.slice(t.end);
    return out.replace(/[ \t]{2,}/g, " ").replace(/[ \t]+$/gm, "");
  }
  const tok = `[${done ? "x" : " "}]${key}`;
  if (existing.length) {
    const t = existing[existing.length - 1];
    return body.slice(0, t.start) + tok + body.slice(t.end);
  }
  return appendToken(body, tok);
}

function appendToken(body: string, tok: string): string {
  const trimmed = body.replace(/\s+$/, "");
  if (!trimmed) return tok;
  const lastLine = trimmed.split("\n").pop()!;
  // keep tokens together on a trailing "data line" if one exists
  const lastLineIsData = lastLine.length > 0 && tokenize(lastLine).length > 0 &&
    lastLine.replace(TOKEN_RE, "").trim() === "";
  return lastLineIsData ? `${trimmed} ${tok}` : `${trimmed}\n\n${tok}`;
}
