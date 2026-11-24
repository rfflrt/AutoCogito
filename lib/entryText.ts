/**
 * Display helpers for entries: a title and an excerpt.
 *
 * If the first line is a markdown-style heading ("# The walk home") it is the title.
 * Otherwise the first sentence is used, with token sigils stripped (@maya -> maya),
 * and the excerpt continues after it so the title is not repeated.
 */
const HEADING = /^#\s+(.+)$/;

export function hasHeading(body: string): boolean {
  return HEADING.test(body.split("\n", 1)[0].trim());
}

export function entryTitle(body: string): { title: string; rest: string } {
  const trimmed = body.trim();
  const first = trimmed.split("\n", 1)[0].trim();
  const h = first.match(HEADING);
  if (h) return { title: h[1].trim(), rest: trimmed.slice(first.length).trim() };

  // a sentence ends at . ! ? followed by space or end; "!Cafe" or "7.5" keep going
  const m = trimmed.match(/^(?:[^\n.!?]|[.!?](?=[^\s]))*[.!?]?/);
  const sentence = (m?.[0] ?? first).trim();
  let title = sentence
    .replace(/(^|\s)[@!#]([\p{L}\p{N}_-]+)/gu, (_, sp, name) => `${sp}${name.replace(/[-_]/g, " ")}`)
    .replace(/\b[a-z][a-z0-9_]*:[^\s]+/g, "")
    .replace(/\[[ xX]?\]\s?\S+/g, "")
    .replace(/[.!?]$/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!title) return { title: "Untitled record", rest: trimmed };
  if (title.length > 48) title = title.slice(0, 46).replace(/\s+\S*$/, "") + "…";
  return { title, rest: trimmed.slice(sentence.length).trim() };
}

/** Local HH:MM from a SQLite UTC "YYYY-MM-DD HH:MM:SS" timestamp. */
export function entryTime(createdAt: string): string {
  const d = new Date(createdAt.replace(" ", "T") + "Z");
  if (Number.isNaN(d.getTime())) return "--:--";
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

/** First paragraph only, for compact excerpts. */
export function firstPara(s: string): string {
  return s.split(/\n\s*\n/)[0];
}

/** Editor helpers: split / join an optional "# Title" first line. */
export function splitHeading(body: string): { title: string; rest: string } {
  const nl = body.indexOf("\n");
  const first = (nl === -1 ? body : body.slice(0, nl)).trim();
  const h = first.match(HEADING);
  if (!h) return { title: "", rest: body };
  return { title: h[1], rest: nl === -1 ? "" : body.slice(nl + 1).replace(/^\s*\n/, "") };
}

export function joinHeading(title: string, rest: string): string {
  const t = title.replace(/\n/g, " ").trim();
  return t ? `# ${t}\n\n${rest}` : rest;
}
