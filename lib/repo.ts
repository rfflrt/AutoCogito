import { db, ensureDailyBackup, preImportBackup, writeMentions } from "./db";
import { addDays, daysBetween, parseYmd, today } from "./dates";
import { parse, tokenize } from "./parser";

export interface Entry {
  id: number;
  date: string;
  body: string;
  created_at: string;
  updated_at: string;
  snippet?: string;
  people: { key: string; name: string; seen: boolean }[];
  places: { key: string; name: string }[];
  tags: string[];
}

export interface MetricDef {
  key: string;
  label: string;
  unit: string;
  type: "number" | "rating" | "text";
  min: number | null;
  max: number | null;
  higher_is_better: number;
  pinned: number;
  sort: number;
  /** goal: at least this when higher_is_better, at most this otherwise */
  target: number | null;
}

/* ------------------------------------------------------------------ write */

export function saveEntry(input: { id?: number; date: string; body: string }): number {
  ensureDailyBackup();
  const d = db();
  const p = parse(input.body);
  const tx = d.transaction(() => {
    let id = input.id;
    if (id) {
      const r = d.prepare("UPDATE entries SET date=?, body=?, updated_at=datetime('now') WHERE id=?")
        .run(input.date, input.body, id);
      if (r.changes === 0) throw new Error("Entry not found");
      d.prepare("DELETE FROM entry_people WHERE entry_id=?").run(id);
      d.prepare("DELETE FROM entry_places WHERE entry_id=?").run(id);
      d.prepare("DELETE FROM entry_tags WHERE entry_id=?").run(id);
      d.prepare("DELETE FROM metric_values WHERE entry_id=?").run(id);
      d.prepare("DELETE FROM habit_logs WHERE entry_id=?").run(id);
      d.prepare("DELETE FROM entry_mentions WHERE entry_id=?").run(id);
    } else {
      id = Number(d.prepare("INSERT INTO entries (date, body) VALUES (?, ?)").run(input.date, input.body).lastInsertRowid);
    }
    for (const person of p.people) {
      d.prepare("INSERT OR IGNORE INTO people (key, name) VALUES (?, ?)").run(person.key, person.name);
      d.prepare("INSERT OR IGNORE INTO entry_people (entry_id, person_id, seen) SELECT ?, id, ? FROM people WHERE key=?").run(id, person.seen ? 1 : 0, person.key);
    }
    for (const place of p.places) {
      d.prepare("INSERT OR IGNORE INTO places (key, name) VALUES (?, ?)").run(place.key, place.name);
      d.prepare("INSERT OR IGNORE INTO entry_places (entry_id, place_id) SELECT ?, id FROM places WHERE key=?").run(id, place.key);
    }
    for (const tag of p.tags) {
      d.prepare("INSERT OR IGNORE INTO tags (name) VALUES (?)").run(tag);
      d.prepare("INSERT OR IGNORE INTO entry_tags (entry_id, tag_id) SELECT ?, id FROM tags WHERE name=?").run(id, tag);
    }
    for (const m of p.metrics) {
      d.prepare("INSERT OR IGNORE INTO metric_defs (key, label, type) VALUES (?, ?, ?)")
        .run(m.key, m.key.charAt(0).toUpperCase() + m.key.slice(1), m.value === null ? "text" : "number");
      d.prepare("INSERT INTO metric_values (entry_id, date, key, value, text) VALUES (?, ?, ?, ?, ?)")
        .run(id, input.date, m.key, m.value, m.text);
    }
    for (const h of p.habits) {
      d.prepare("INSERT INTO habit_logs (entry_id, date, name, done) VALUES (?, ?, ?, ?)").run(id, input.date, h.key, h.done ? 1 : 0);
    }
    writeMentions(d, id, input.body);
    cleanupOrphans();
    return id;
  });
  return tx();
}

export function deleteEntry(id: number) {
  ensureDailyBackup();
  const d = db();
  d.transaction(() => {
    d.prepare("DELETE FROM entries WHERE id=?").run(id);
    cleanupOrphans();
  })();
}

function cleanupOrphans() {
  const d = db();
  d.exec(`
    DELETE FROM people WHERE notes='' AND id NOT IN (SELECT person_id FROM entry_people);
    DELETE FROM places WHERE notes='' AND lat IS NULL AND id NOT IN (SELECT place_id FROM entry_places);
    DELETE FROM tags WHERE id NOT IN (SELECT tag_id FROM entry_tags);
  `);
}

export function updatePerson(key: string, fields: { notes?: string; name?: string }) {
  const p = getPersonRow(key);
  if (!p) return;
  db().prepare("UPDATE people SET notes=?, name=? WHERE key=?").run(fields.notes ?? p.notes, fields.name ?? p.name, key);
}

export function updatePlace(key: string, fields: { notes?: string; name?: string; lat?: number | null; lng?: number | null }) {
  const p = getPlaceRow(key);
  if (!p) return;
  db().prepare("UPDATE places SET notes=?, name=?, lat=?, lng=? WHERE key=?").run(
    fields.notes ?? p.notes, fields.name ?? p.name,
    fields.lat !== undefined ? fields.lat : p.lat, fields.lng !== undefined ? fields.lng : p.lng, key,
  );
}

export function saveMetricDef(m: Partial<MetricDef> & { key: string }) {
  const cur = db().prepare("SELECT * FROM metric_defs WHERE key=?").get(m.key) as MetricDef | undefined;
  const v = { label: m.key, unit: "", type: "number", min: null, max: null, higher_is_better: 1, pinned: 0, sort: 100, target: null, ...cur, ...m };
  db().prepare(`INSERT INTO metric_defs (key,label,unit,type,min,max,higher_is_better,pinned,sort,target)
    VALUES (@key,@label,@unit,@type,@min,@max,@higher_is_better,@pinned,@sort,@target)
    ON CONFLICT(key) DO UPDATE SET label=@label, unit=@unit, type=@type, min=@min, max=@max,
    higher_is_better=@higher_is_better, pinned=@pinned, sort=@sort, target=@target`).run(v);
}

export function deleteMetricDef(key: string) {
  db().prepare("DELETE FROM metric_defs WHERE key=? AND key NOT IN (SELECT DISTINCT key FROM metric_values)").run(key);
}

/* ------------------------------------------------------------------- read */

function hydrate(rows: Omit<Entry, "people" | "places" | "tags">[]): Entry[] {
  if (!rows.length) return [];
  const d = db();
  const ids = rows.map((r) => r.id);
  const ph = ids.map(() => "?").join(",");
  const people = d.prepare(`SELECT ep.entry_id, p.key, p.name, ep.seen FROM entry_people ep JOIN people p ON p.id=ep.person_id WHERE ep.entry_id IN (${ph})`).all(...ids) as { entry_id: number; key: string; name: string; seen: number }[];
  const places = d.prepare(`SELECT ep.entry_id, p.key, p.name FROM entry_places ep JOIN places p ON p.id=ep.place_id WHERE ep.entry_id IN (${ph})`).all(...ids) as { entry_id: number; key: string; name: string }[];
  const tags = d.prepare(`SELECT et.entry_id, t.name FROM entry_tags et JOIN tags t ON t.id=et.tag_id WHERE et.entry_id IN (${ph})`).all(...ids) as { entry_id: number; name: string }[];
  return rows.map((r) => ({
    ...r,
    people: people.filter((x) => x.entry_id === r.id).map(({ key, name, seen }) => ({ key, name, seen: !!seen })),
    places: places.filter((x) => x.entry_id === r.id).map(({ key, name }) => ({ key, name })),
    tags: tags.filter((x) => x.entry_id === r.id).map((x) => x.name),
  }));
}

export function getEntry(id: number): Entry | null {
  const row = db().prepare("SELECT * FROM entries WHERE id=?").get(id) as Entry | undefined;
  return row ? hydrate([row])[0] : null;
}

/** Turn free text into a safe FTS5 prefix query. */
export function ftsQuery(q: string): string {
  return q
    .replace(/[@!#]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/["*()^:]/g, ""))
    .filter(Boolean)
    .map((w) => `"${w}"*`)
    .join(" ");
}

export interface EntryFilter {
  q?: string;
  person?: string;
  place?: string;
  tag?: string;
  collection?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

export function listEntries(f: EntryFilter = {}): { entries: Entry[]; total: number } {
  const where: string[] = [];
  const args: (string | number)[] = [];
  let from = "entries e";
  let select = "e.*";
  let order = "e.date DESC, e.id DESC";
  const fq = f.q ? ftsQuery(f.q) : "";
  if (fq) {
    from += " JOIN entries_fts ON entries_fts.rowid = e.id";
    where.push("entries_fts MATCH ?");
    args.push(fq);
    select += ", snippet(entries_fts, 0, '⟦', '⟧', '…', 28) AS snippet";
    order = "bm25(entries_fts), e.date DESC";
  }
  if (f.person) {
    where.push("e.id IN (SELECT entry_id FROM entry_people ep JOIN people p ON p.id=ep.person_id WHERE p.key=?)");
    args.push(f.person);
  }
  if (f.place) {
    where.push("e.id IN (SELECT entry_id FROM entry_places ep JOIN places p ON p.id=ep.place_id WHERE p.key=?)");
    args.push(f.place);
  }
  if (f.tag) {
    where.push("e.id IN (SELECT entry_id FROM entry_tags et JOIN tags t ON t.id=et.tag_id WHERE t.name=?)");
    args.push(f.tag.toLowerCase());
  }
  if (f.collection) {
    const c = db().prepare("SELECT * FROM collections WHERE key=?").get(f.collection) as CollectionRow | undefined;
    const m = c ? membership(c) : { sql: "0", args: [] };
    where.push(m.sql);
    args.push(...m.args);
  }
  if (f.from) { where.push("e.date >= ?"); args.push(f.from); }
  if (f.to) { where.push("e.date <= ?"); args.push(f.to); }
  const w = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const total = (db().prepare(`SELECT count(*) n FROM ${from} ${w}`).get(...args) as { n: number }).n;
  const rows = db().prepare(`SELECT ${select} FROM ${from} ${w} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .all(...args, f.limit ?? 30, f.offset ?? 0) as Entry[];
  return { entries: hydrate(rows), total };
}

export function entriesOnDate(date: string): Entry[] {
  return hydrate(db().prepare("SELECT * FROM entries WHERE date=? ORDER BY id").all(date) as Entry[]);
}

/* ------------------------------------------------------- people & places */

interface PersonRow { id: number; key: string; name: string; notes: string }
interface PlaceRow extends PersonRow { lat: number | null; lng: number | null }

const getPersonRow = (key: string) => db().prepare("SELECT * FROM people WHERE key=?").get(key) as PersonRow | undefined;
const getPlaceRow = (key: string) => db().prepare("SELECT * FROM places WHERE key=?").get(key) as PlaceRow | undefined;

export interface PersonSummary { key: string; name: string; notes: string; n: number; first: string | null; last: string | null }
/** n = entries that cite them at all; seen = entries where you were with them (@Name);
 *  firstSeen/last = first and last day you were with them (~Name mentions don't count) */
export interface PersonListing extends PersonSummary { seen: number; firstSeen: string | null }
export interface PlaceSummary extends PersonSummary { lat: number | null; lng: number | null }

export function listPeople(): PersonListing[] {
  return db().prepare(`
    SELECT p.key, p.name, p.notes, count(e.id) n, coalesce(sum(ep.seen), 0) seen, min(e.date) first,
      min(CASE WHEN ep.seen=1 THEN e.date END) firstSeen, max(CASE WHEN ep.seen=1 THEN e.date END) last
    FROM people p LEFT JOIN entry_people ep ON ep.person_id=p.id LEFT JOIN entries e ON e.id=ep.entry_id
    GROUP BY p.id ORDER BY n DESC, p.name`).all() as PersonListing[];
}

export function listPlaces(): PlaceSummary[] {
  return db().prepare(`
    SELECT p.key, p.name, p.notes, p.lat, p.lng, count(e.id) n, min(e.date) first, max(e.date) last
    FROM places p LEFT JOIN entry_places ep ON ep.place_id=p.id LEFT JOIN entries e ON e.id=ep.entry_id
    GROUP BY p.id ORDER BY n DESC, p.name`).all() as PlaceSummary[];
}

export function listTags(): { name: string; n: number }[] {
  return db().prepare(`SELECT t.name, count(*) n FROM tags t JOIN entry_tags et ON et.tag_id=t.id GROUP BY t.id ORDER BY n DESC`).all() as { name: string; n: number }[];
}

function moodWith(table: "entry_people" | "entry_places", col: string, id: number) {
  const onlySeen = table === "entry_people" ? " AND x.seen=1" : "";
  return db().prepare(`
    SELECT avg(mv.value) v, count(*) n FROM metric_values mv
    WHERE mv.key='mood' AND mv.date IN (SELECT e.date FROM entries e JOIN ${table} x ON x.entry_id=e.id WHERE x.${col}=?${onlySeen})`).get(id) as { v: number | null; n: number };
}

export function overallMood(): number | null {
  return (db().prepare("SELECT avg(value) v FROM metric_values WHERE key='mood'").get() as { v: number | null }).v;
}

type Kind = "person" | "place" | "tag";
const KIND_TABLE: Record<Kind, { table: string; cols: string }> = {
  person: { table: "people", cols: "r.key, r.name" },
  place: { table: "places", cols: "r.key, r.name" },
  tag: { table: "tags", cols: "r.name" },
};

/**
 * Things of kind `other` mentioned in the same paragraph as (kind, id).
 * n = number of entries in which they share at least one paragraph.
 */
function linked(kind: Kind, id: number, other: Kind, limit = 12) {
  const { table, cols } = KIND_TABLE[other];
  return db().prepare(`SELECT ${cols}, count(DISTINCT a.entry_id) n
    FROM entry_mentions a
    JOIN entry_mentions b ON b.entry_id=a.entry_id AND b.para=a.para AND b.kind=? AND NOT (b.kind=a.kind AND b.ref_id=a.ref_id)
    JOIN ${table} r ON r.id=b.ref_id
    WHERE a.kind=? AND a.ref_id=?
    GROUP BY r.id ORDER BY n DESC, r.name LIMIT ?`).all(other, kind, id, limit);
}

export function personDetail(key: string) {
  const p = getPersonRow(key);
  if (!p) return null;
  const d = db();
  const summary = listPeople().find((x) => x.key === key)!;
  const monthly = d.prepare(`SELECT substr(e.date,1,7) month, count(*) n FROM entries e JOIN entry_people ep ON ep.entry_id=e.id
    WHERE ep.person_id=? GROUP BY month ORDER BY month`).all(p.id) as { month: string; n: number }[];
  const withPeople = linked("person", p.id, "person") as { key: string; name: string; n: number }[];
  const atPlaces = linked("person", p.id, "place") as { key: string; name: string; n: number }[];
  const tags = linked("person", p.id, "tag") as { name: string; n: number }[];
  return { ...summary, monthly, withPeople, atPlaces, tags, mood: moodWith("entry_people", "person_id", p.id), overallMood: overallMood() };
}

export function placeDetail(key: string) {
  const p = getPlaceRow(key);
  if (!p) return null;
  const d = db();
  const summary = listPlaces().find((x) => x.key === key)!;
  const monthly = d.prepare(`SELECT substr(e.date,1,7) month, count(*) n FROM entries e JOIN entry_places ep ON ep.entry_id=e.id
    WHERE ep.place_id=? GROUP BY month ORDER BY month`).all(p.id) as { month: string; n: number }[];
  const people = linked("place", p.id, "person") as { key: string; name: string; n: number }[];
  const tags = linked("place", p.id, "tag") as { name: string; n: number }[];
  return { ...summary, monthly, people, tags, mood: moodWith("entry_places", "place_id", p.id), overallMood: overallMood() };
}

/** Every day each person/place appears on, per entry (the terminal client leaves out the entry it is editing).
 *  seen: 1 for @Name that day, 0 if only ~mentioned. Places are always 1. */
export function entityDays() {
  const d = db();
  const rows = (sql: string) => d.prepare(sql).all() as { key: string; name: string; id: number; date: string; seen: number }[];
  const group = (r: ReturnType<typeof rows>) => {
    const out: Record<string, { name: string; days: [number, string, number][] }> = {};
    for (const x of r) (out[x.key] ??= { name: x.name, days: [] }).days.push([x.id, x.date, x.seen]);
    return out;
  };
  return {
    people: group(rows(`SELECT p.key, p.name, e.id, e.date, ep.seen FROM entry_people ep JOIN people p ON p.id=ep.person_id
      JOIN entries e ON e.id=ep.entry_id ORDER BY e.date`)),
    places: group(rows(`SELECT p.key, p.name, e.id, e.date, 1 seen FROM entry_places ep JOIN places p ON p.id=ep.place_id
      JOIN entries e ON e.id=ep.entry_id ORDER BY e.date`)),
  };
}

/* --------------------------------------------------------------- metrics */

export function metricDefs(): MetricDef[] {
  return db().prepare("SELECT * FROM metric_defs ORDER BY sort, key").all() as MetricDef[];
}

export function metricDefsInUse(): (MetricDef & { n: number })[] {
  return db().prepare(`SELECT d.*, count(v.id) n FROM metric_defs d LEFT JOIN metric_values v ON v.key=d.key
    GROUP BY d.key ORDER BY d.sort, d.key`).all() as (MetricDef & { n: number })[];
}

/** Daily average for a numeric metric. */
export function metricSeries(key: string, from?: string): { date: string; value: number }[] {
  return db().prepare(`SELECT date, avg(value) value FROM metric_values WHERE key=? AND value IS NOT NULL
    ${from ? "AND date >= ?" : ""} GROUP BY date ORDER BY date`).all(...(from ? [key, from] : [key])) as { date: string; value: number }[];
}

/** date -> { metricKey -> daily avg } for all numeric metrics. */
export function dailyMetricTable(): Map<string, Record<string, number>> {
  const rows = db().prepare(`SELECT date, key, avg(value) v FROM metric_values WHERE value IS NOT NULL GROUP BY date, key`).all() as { date: string; key: string; v: number }[];
  const m = new Map<string, Record<string, number>>();
  for (const r of rows) {
    if (!m.has(r.date)) m.set(r.date, {});
    m.get(r.date)![r.key] = r.v;
  }
  return m;
}

export function textMetricCounts(key: string): { text: string; n: number }[] {
  return db().prepare(`SELECT text, count(*) n FROM metric_values WHERE key=? AND text IS NOT NULL GROUP BY text ORDER BY n DESC`).all(key) as { text: string; n: number }[];
}

export function habitNames(): { name: string; n: number; done: number }[] {
  return db().prepare(`SELECT name, count(*) n, sum(done) done FROM habit_logs GROUP BY name ORDER BY n DESC`).all() as { name: string; n: number; done: number }[];
}

export function habitLogs(from: string): { date: string; name: string; done: number }[] {
  return db().prepare(`SELECT date, name, max(done) done FROM habit_logs WHERE date >= ? GROUP BY date, name ORDER BY date`).all(from) as { date: string; name: string; done: number }[];
}

export function habitStreak(name: string): number {
  const rows = db().prepare(`SELECT date, max(done) done FROM habit_logs WHERE name=? GROUP BY date ORDER BY date DESC`).all(name) as { date: string; done: number }[];
  let streak = 0;
  let expect = today();
  for (const r of rows) {
    if (streak === 0 && r.date !== expect && r.date === addDays(expect, -1)) expect = r.date; // allow yesterday
    if (r.date !== expect || !r.done) break;
    streak++;
    expect = addDays(expect, -1);
  }
  return streak;
}

/* ------------------------------------------------------------- dashboard */

export function entryDates(): string[] {
  return (db().prepare("SELECT DISTINCT date FROM entries ORDER BY date").all() as { date: string }[]).map((r) => r.date);
}

export function streaks(): { current: number; longest: number } {
  const dates = entryDates();
  let longest = 0, run = 0;
  for (let i = 0; i < dates.length; i++) {
    run = i > 0 && daysBetween(dates[i - 1], dates[i]) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  let current = 0;
  const t = today();
  const last = dates[dates.length - 1];
  if (last && daysBetween(last, t) <= 1) {
    current = 1;
    for (let i = dates.length - 1; i > 0 && daysBetween(dates[i - 1], dates[i]) === 1; i--) current++;
  }
  return { current, longest };
}

export function heatmapData(from: string): { date: string; n: number; mood: number | null; words: number }[] {
  return db().prepare(`
    SELECT e.date, count(*) n,
      (SELECT avg(value) FROM metric_values mv WHERE mv.key='mood' AND mv.date=e.date) mood,
      sum(length(e.body) - length(replace(e.body, ' ', '')) + 1) words
    FROM entries e WHERE e.date >= ? GROUP BY e.date`).all(from) as { date: string; n: number; mood: number | null; words: number }[];
}

export function totals() {
  return db().prepare(`SELECT
    (SELECT count(*) FROM entries) entries,
    (SELECT count(DISTINCT date) FROM entries) days,
    (SELECT count(*) FROM people) people,
    (SELECT count(*) FROM places) places,
    (SELECT count(*) FROM tags) tags,
    (SELECT min(date) FROM entries) first,
    (SELECT coalesce(sum(length(body) - length(replace(body, ' ', '')) + 1),0) FROM entries) words`).get() as
    { entries: number; days: number; people: number; places: number; tags: number; first: string | null; words: number };
}

export function onThisDay(): Entry[] {
  const t = today();
  return hydrate(db().prepare(`SELECT * FROM entries WHERE substr(date,6)=? AND date<? ORDER BY date DESC LIMIT 5`).all(t.slice(5), t) as Entry[]);
}

export function randomMemory(): Entry | null {
  const row = db().prepare(`SELECT * FROM entries WHERE date < ? ORDER BY random() LIMIT 1`).get(addDays(today(), -14)) as Entry | undefined;
  return row ? hydrate([row])[0] : null;
}

export function topPeopleSince(from: string, limit = 6) {
  return db().prepare(`SELECT p.key, p.name, count(*) n FROM entry_people ep JOIN people p ON p.id=ep.person_id JOIN entries e ON e.id=ep.entry_id
    WHERE e.date>=? AND ep.seen=1 GROUP BY p.id ORDER BY n DESC LIMIT ?`).all(from, limit) as { key: string; name: string; n: number }[];
}

export function topPlacesSince(from: string, limit = 6) {
  return db().prepare(`SELECT p.key, p.name, count(*) n FROM entry_places ep JOIN places p ON p.id=ep.place_id JOIN entries e ON e.id=ep.entry_id
    WHERE e.date>=? GROUP BY p.id ORDER BY n DESC LIMIT ?`).all(from, limit) as { key: string; name: string; n: number }[];
}

/**
 * Everyone you have been seeing regularly lately. Only people seen on at least
 * REGULAR_DAYS distinct days in the last 90 days count, and their usual gap is
 * measured inside that window, so old or one-off acquaintances drop out on
 * their own. `close` marks the inner circle (CLOSE_DAYS+ days in 90).
 * `dueAt` is how many days without them makes them overdue: twice their usual gap, at least 14.
 */
export const REGULAR_DAYS = 4;
export const CLOSE_DAYS = 8;
export const OVERDUE_MIN_DAYS = 14;
export function regulars() {
  const t = today();
  const rows = db().prepare(`
    SELECT p.name, p.key, count(DISTINCT e.date) days, min(e.date) first, max(e.date) last
    FROM entry_people ep JOIN people p ON p.id=ep.person_id JOIN entries e ON e.id=ep.entry_id
    WHERE ep.seen=1 AND e.date > ? AND e.date <= ?
    GROUP BY p.id HAVING days >= ?`).all(addDays(t, -90), t, REGULAR_DAYS) as { name: string; key: string; days: number; first: string; last: string }[];
  return rows
    .map((p) => {
      const avgGap = Math.max(1, Math.round(daysBetween(p.first, p.last) / (p.days - 1)));
      const since = daysBetween(p.last, t);
      const dueAt = Math.max(OVERDUE_MIN_DAYS, avgGap * 2);
      return { ...p, since, avgGap, dueAt, overdue: since >= dueAt, close: p.days >= CLOSE_DAYS };
    })
    .sort((a, b) => Number(b.close) - Number(a.close) || b.since / b.avgGap - a.since / a.avgGap);
}

/** Regulars you have been drifting from: gone well beyond their usual rhythm, close people first. */
export function peopleReminders(limit = Infinity) {
  return regulars().filter((p) => p.overdue).slice(0, limit);
}

/* --------------------------------------------------------------- graph */

export function graphData() {
  const d = db();
  const people = d.prepare(`SELECT p.key, p.name, count(*) n FROM people p JOIN entry_people ep ON ep.person_id=p.id GROUP BY p.id`).all() as { key: string; name: string; n: number }[];
  const places = d.prepare(`SELECT p.key, p.name, count(*) n FROM places p JOIN entry_places ep ON ep.place_id=p.id GROUP BY p.id`).all() as { key: string; name: string; n: number }[];
  // links = shared paragraphs; n = number of entries where they share one;
  // seen = 1 if at least once neither side was only a ~mention (otherwise the graph draws it dashed)
  const pp = d.prepare(`SELECT a.key s, b.key t, count(DISTINCT x.entry_id) n, max(x.seen*y.seen) seen
    FROM entry_mentions x JOIN entry_mentions y ON y.entry_id=x.entry_id AND y.para=x.para AND y.kind='person' AND y.ref_id>x.ref_id
    JOIN people a ON a.id=x.ref_id JOIN people b ON b.id=y.ref_id
    WHERE x.kind='person' GROUP BY x.ref_id, y.ref_id`).all() as { s: string; t: string; n: number; seen: number }[];
  const pl = d.prepare(`SELECT a.key s, b.key t, count(DISTINCT x.entry_id) n, max(x.seen*y.seen) seen
    FROM entry_mentions x JOIN entry_mentions y ON y.entry_id=x.entry_id AND y.para=x.para AND y.kind='place'
    JOIN people a ON a.id=x.ref_id JOIN places b ON b.id=y.ref_id
    WHERE x.kind='person' GROUP BY x.ref_id, y.ref_id`).all() as { s: string; t: string; n: number; seen: number }[];
  // the most used topics, linked to the people and places they share a paragraph with
  const tags = d.prepare(`SELECT t.name, count(*) n FROM tags t JOIN entry_tags et ON et.tag_id=t.id GROUP BY t.id ORDER BY n DESC LIMIT 14`).all() as { name: string; n: number }[];
  const tagNames = new Set(tags.map((t) => t.name));
  const xt = d.prepare(`SELECT x.kind, CASE x.kind WHEN 'person' THEN a.key ELSE b.key END s, t.name t, count(DISTINCT x.entry_id) n, max(x.seen*y.seen) seen
    FROM entry_mentions x JOIN entry_mentions y ON y.entry_id=x.entry_id AND y.para=x.para AND y.kind='tag'
    JOIN tags t ON t.id=y.ref_id
    LEFT JOIN people a ON x.kind='person' AND a.id=x.ref_id
    LEFT JOIN places b ON x.kind='place' AND b.id=x.ref_id
    WHERE x.kind IN ('person','place') GROUP BY x.kind, x.ref_id, y.ref_id`).all() as { kind: "person" | "place"; s: string; t: string; n: number; seen: number }[];
  return {
    nodes: [
      ...people.map((p) => ({ id: `person:${p.key}`, name: p.name, kind: "person" as const, n: p.n, key: p.key })),
      ...places.map((p) => ({ id: `place:${p.key}`, name: p.name, kind: "place" as const, n: p.n, key: p.key })),
      ...tags.map((t) => ({ id: `tag:${t.name}`, name: t.name, kind: "tag" as const, n: t.n, key: t.name })),
    ],
    links: [
      ...pp.map((l) => ({ source: `person:${l.s}`, target: `person:${l.t}`, n: l.n, seen: !!l.seen })),
      ...pl.map((l) => ({ source: `person:${l.s}`, target: `place:${l.t}`, n: l.n, seen: !!l.seen })),
      ...xt.filter((l) => tagNames.has(l.t)).map((l) => ({ source: `${l.kind}:${l.s}`, target: `tag:${l.t}`, n: l.n, seen: !!l.seen })),
    ],
  };
}

/* ---------------------------------------------------------- year review */

export function yearReview(year: number) {
  const d = db();
  const from = `${year}-01-01`, to = `${year}-12-31`;
  const t = d.prepare(`SELECT count(*) entries, count(DISTINCT date) days,
      coalesce(sum(length(body) - length(replace(body, ' ', '')) + 1),0) words FROM entries WHERE date BETWEEN ? AND ?`)
    .get(from, to) as { entries: number; days: number; words: number };
  const topPeople = d.prepare(`SELECT p.key, p.name, count(*) n FROM entry_people ep JOIN people p ON p.id=ep.person_id JOIN entries e ON e.id=ep.entry_id
    WHERE e.date BETWEEN ? AND ? AND ep.seen=1 GROUP BY p.id ORDER BY n DESC LIMIT 5`).all(from, to) as { key: string; name: string; n: number }[];
  const topPlaces = d.prepare(`SELECT p.key, p.name, count(*) n FROM entry_places ep JOIN places p ON p.id=ep.place_id JOIN entries e ON e.id=ep.entry_id
    WHERE e.date BETWEEN ? AND ? GROUP BY p.id ORDER BY n DESC LIMIT 5`).all(from, to) as { key: string; name: string; n: number }[];
  const topTags = d.prepare(`SELECT t.name, count(*) n FROM entry_tags et JOIN tags t ON t.id=et.tag_id JOIN entries e ON e.id=et.entry_id
    WHERE e.date BETWEEN ? AND ? GROUP BY t.id ORDER BY n DESC LIMIT 8`).all(from, to) as { name: string; n: number }[];
  const newPeople = (d.prepare(`SELECT count(*) n FROM (SELECT ep.person_id, min(e.date) f FROM entry_people ep JOIN entries e ON e.id=ep.entry_id WHERE ep.seen=1 GROUP BY ep.person_id) WHERE f BETWEEN ? AND ?`).get(from, to) as { n: number }).n;
  const months = d.prepare(`SELECT substr(date,6,2) m, avg(value) mood, count(*) n FROM metric_values WHERE key='mood' AND date BETWEEN ? AND ? GROUP BY m ORDER BY m`).all(from, to) as { m: string; mood: number; n: number }[];
  const weekdays = d.prepare(`SELECT cast(strftime('%w', date) as int) w, avg(value) mood FROM metric_values WHERE key='mood' AND date BETWEEN ? AND ? GROUP BY w`).all(from, to) as { w: number; mood: number }[];
  const sums = d.prepare(`SELECT key, sum(value) total, avg(value) avg, count(*) n FROM metric_values WHERE value IS NOT NULL AND date BETWEEN ? AND ? GROUP BY key`).all(from, to) as { key: string; total: number; avg: number; n: number }[];
  const habits = d.prepare(`SELECT name, sum(done) done, count(*) n FROM habit_logs WHERE date BETWEEN ? AND ? GROUP BY name ORDER BY done DESC`).all(from, to) as { name: string; done: number; n: number }[];
  const bestDay = d.prepare(`SELECT date, value FROM metric_values WHERE key='mood' AND date BETWEEN ? AND ? ORDER BY value DESC, date LIMIT 1`).get(from, to) as { date: string; value: number } | undefined;
  const pixels = heatmapData(from).filter((x) => x.date <= to);
  const years = (d.prepare(`SELECT DISTINCT substr(date,1,4) y FROM entries ORDER BY y DESC`).all() as { y: string }[]).map((r) => Number(r.y));
  return { year, ...t, topPeople, topPlaces, topTags, newPeople, months, weekdays, sums, habits, bestDay, pixels, years };
}

/* -------------------------------------------------------- suggestions */

export function suggestions() {
  const d = db();
  return {
    people: (d.prepare(`SELECT p.key, p.name FROM people p LEFT JOIN entry_people ep ON ep.person_id=p.id GROUP BY p.id ORDER BY count(ep.entry_id) DESC`).all() as { key: string; name: string }[]),
    places: (d.prepare(`SELECT p.key, p.name FROM places p LEFT JOIN entry_places ep ON ep.place_id=p.id GROUP BY p.id ORDER BY count(ep.entry_id) DESC`).all() as { key: string; name: string }[]),
    tags: listTags().map((t) => t.name),
    habits: habitNames().map((h) => h.name),
    metrics: metricDefs(),
  };
}

/* -------------------------------------------------------- import/export */

export function exportAll() {
  const d = db();
  return {
    app: "AutoCogito",
    version: 1,
    exported_at: new Date().toISOString(),
    entries: d.prepare("SELECT date, body, created_at, updated_at FROM entries ORDER BY date, id").all(),
    people: d.prepare("SELECT key, name, notes FROM people").all(),
    places: d.prepare("SELECT key, name, notes, lat, lng FROM places").all(),
    metric_defs: metricDefs(),
    collections: (d.prepare("SELECT id, key, name, description, date_from, date_to FROM collections").all() as CollectionRow[]).map((c) => ({
      key: c.key, name: c.name, description: c.description, date_from: c.date_from, date_to: c.date_to,
      entries: d.prepare(`SELECT e.date, e.body FROM collection_entries ce JOIN entries e ON e.id=ce.entry_id WHERE ce.collection_id=?`).all(c.id),
    })),
  };
}

export function exportMarkdown(): string {
  const rows = db().prepare("SELECT date, body FROM entries ORDER BY date, id").all() as { date: string; body: string }[];
  return `# AutoCogito diary\n\n` + rows.map((r) => `## ${r.date} (${parseYmd(r.date).toLocaleDateString("en-GB", { weekday: "long" })})\n\n${r.body.trim()}\n`).join("\n");
}

export function importAll(data: ReturnType<typeof exportAll>, mode: "merge" | "replace") {
  ensureDailyBackup();
  if (mode === "replace") preImportBackup();
  const d = db();
  d.transaction(() => {
    if (mode === "replace") {
      d.exec("DELETE FROM entries; DELETE FROM people; DELETE FROM places; DELETE FROM tags; DELETE FROM collections;");
    }
    for (const m of data.metric_defs ?? []) saveMetricDef(m);
    for (const e of (data.entries ?? []) as { date: string; body: string }[]) {
      const dup = d.prepare("SELECT id FROM entries WHERE date=? AND body=?").get(e.date, e.body);
      if (!dup) saveEntry({ date: e.date, body: e.body });
    }
    for (const p of (data.people ?? []) as { key: string; name: string; notes: string }[]) {
      d.prepare("INSERT INTO people (key,name,notes) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET notes=excluded.notes, name=excluded.name").run(p.key, p.name, p.notes ?? "");
    }
    for (const p of (data.places ?? []) as { key: string; name: string; notes: string; lat: number | null; lng: number | null }[]) {
      d.prepare("INSERT INTO places (key,name,notes,lat,lng) VALUES (?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET notes=excluded.notes, name=excluded.name, lat=excluded.lat, lng=excluded.lng")
        .run(p.key, p.name, p.notes ?? "", p.lat ?? null, p.lng ?? null);
    }
    type ImportedCollection = { key: string; name: string; description?: string; date_from?: string | null; date_to?: string | null; entries?: { date: string; body: string }[] };
    for (const c of ((data as { collections?: ImportedCollection[] }).collections ?? [])) {
      d.prepare(`INSERT INTO collections (key,name,description,date_from,date_to) VALUES (?,?,?,?,?)
        ON CONFLICT(key) DO UPDATE SET name=excluded.name, description=excluded.description, date_from=excluded.date_from, date_to=excluded.date_to`)
        .run(c.key, c.name, c.description ?? "", c.date_from ?? null, c.date_to ?? null);
      for (const e of c.entries ?? []) {
        d.prepare(`INSERT OR IGNORE INTO collection_entries (collection_id, entry_id)
          SELECT c.id, e.id FROM collections c, entries e WHERE c.key=? AND e.date=? AND e.body=?`).run(c.key, e.date, e.body);
      }
    }
  })();
}

/** Entries and distinct logged days per month ("YYYY-MM"). */
export function monthStats(): Map<string, { entries: number; days: number }> {
  const rows = db().prepare(`SELECT substr(date,1,7) m, count(*) entries, count(DISTINCT date) days FROM entries GROUP BY m`).all() as { m: string; entries: number; days: number }[];
  return new Map(rows.map((r) => [r.m, { entries: r.entries, days: r.days }]));
}

/** Per-person mention dates since `from`, and average day-mood when they appear. */
export function peopleSignals(from: string) {
  const d = db();
  const dates = d.prepare(`SELECT p.key, e.date FROM entry_people ep JOIN people p ON p.id=ep.person_id JOIN entries e ON e.id=ep.entry_id
    WHERE e.date >= ? AND ep.seen=1`).all(from) as { key: string; date: string }[];
  const moods = d.prepare(`SELECT p.key, avg(m.v) mood FROM people p
    JOIN (SELECT DISTINCT ep.person_id, e.date FROM entry_people ep JOIN entries e ON e.id=ep.entry_id WHERE ep.seen=1) x ON x.person_id=p.id
    JOIN (SELECT date, avg(value) v FROM metric_values WHERE key='mood' GROUP BY date) m ON m.date=x.date
    GROUP BY p.id`).all() as { key: string; mood: number }[];
  const social = d.prepare(`SELECT
      (SELECT avg(v) FROM (SELECT date, avg(value) v FROM metric_values WHERE key='mood' GROUP BY date) m
        WHERE m.date IN (SELECT e.date FROM entries e JOIN entry_people ep ON ep.entry_id=e.id WHERE ep.seen=1)) withPeople,
      (SELECT avg(v) FROM (SELECT date, avg(value) v FROM metric_values WHERE key='mood' GROUP BY date) m
        WHERE m.date NOT IN (SELECT e.date FROM entries e JOIN entry_people ep ON ep.entry_id=e.id WHERE ep.seen=1)) alone`).get() as { withPeople: number | null; alone: number | null };
  return { dates, mood: new Map(moods.map((m) => [m.key, m.mood])), social };
}

/* ------------------------------------------------------ rename & merge */

export type EntityKind = "person" | "place";
const ENTITY: Record<EntityKind, { table: string; link: string; col: string; sigil: string }> = {
  person: { table: "people", link: "entry_people", col: "person_id", sigil: "@" },
  place: { table: "places", link: "entry_places", col: "place_id", sigil: "!" },
};

/**
 * Rename a person or place, or merge it into another one when the new name already exists.
 * Every entry that mentions it is rewritten (@old -> @New-Name) and re-parsed, so links,
 * counts and paragraphs stay consistent. Notes and a pinned location carry over on merge.
 */
export function renameEntity(kind: EntityKind, fromKey: string, newName: string): { key: string; merged: boolean; entries: number } {
  const { table, link, col, sigil } = ENTITY[kind];
  const slug = newName.trim().replace(/\s+/g, "-");
  const tok = tokenize(`${sigil}${slug}`);
  if (tok.length !== 1 || tok[0].type !== kind || tok[0].raw.length !== slug.length + 1) {
    throw new Error("Use letters, digits, spaces, - or _ only.");
  }
  const newKey = tok[0].key, display = tok[0].name;
  const d = db();
  type Row = { id: number; key: string; name: string; notes: string; lat?: number | null; lng?: number | null };
  const src = d.prepare(`SELECT * FROM ${table} WHERE key=?`).get(fromKey) as Row | undefined;
  if (!src) throw new Error("Not found.");

  if (newKey === fromKey) {
    d.prepare(`UPDATE ${table} SET name=? WHERE id=?`).run(display, src.id);
    return { key: newKey, merged: false, entries: 0 };
  }

  ensureDailyBackup();
  const target = d.prepare(`SELECT * FROM ${table} WHERE key=?`).get(newKey) as Row | undefined;
  return d.transaction(() => {
    if (!target) {
      d.prepare(`UPDATE ${table} SET key=?, name=? WHERE id=?`).run(newKey, display, src.id);
    } else {
      const notes = [target.notes, src.notes].filter((n) => n.trim()).join("\n\n");
      if (kind === "place") {
        d.prepare("UPDATE places SET notes=?, lat=?, lng=? WHERE id=?")
          .run(notes, target.lat ?? src.lat ?? null, target.lng ?? src.lng ?? null, target.id);
      } else {
        d.prepare("UPDATE people SET notes=? WHERE id=?").run(notes, target.id);
      }
    }
    const rows = d.prepare(`SELECT e.id, e.date, e.body FROM entries e JOIN ${link} l ON l.entry_id=e.id WHERE l.${col}=?`)
      .all(src.id) as { id: number; date: string; body: string }[];
    for (const e of rows) {
      let body = e.body;
      for (const t of tokenize(body).filter((t) => t.type === kind && t.key === fromKey).reverse()) {
        body = body.slice(0, t.start) + t.raw[0] + slug + body.slice(t.end); // keeps @ vs ~
      }
      saveEntry({ id: e.id, date: e.date, body });
    }
    if (target) d.prepare(`DELETE FROM ${table} WHERE id=?`).run(src.id);
    return { key: newKey, merged: !!target, entries: rows.length };
  })();
}

/* ------------------------------------------------------------ collections */

export interface CollectionRow { id: number; key: string; name: string; description: string; date_from: string | null; date_to: string | null }

/** SQL predicate on alias `e`: hand-picked entries, plus every entry inside the date range if one is set. */
function membership(c: CollectionRow): { sql: string; args: (string | number)[] } {
  const parts = ["e.id IN (SELECT entry_id FROM collection_entries WHERE collection_id=?)"];
  const args: (string | number)[] = [c.id];
  if (c.date_from || c.date_to) {
    parts.push("(e.date >= ? AND e.date <= ?)");
    args.push(c.date_from ?? "0000-00-00", c.date_to ?? "9999-99-99");
  }
  return { sql: `(${parts.join(" OR ")})`, args };
}

const collectionSlug = (name: string) =>
  name.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "collection";

export function listCollections() {
  const d = db();
  const rows = d.prepare("SELECT * FROM collections ORDER BY coalesce(date_from, created_at) DESC").all() as CollectionRow[];
  return rows.map((c) => {
    const m = membership(c);
    const s = d.prepare(`SELECT count(*) n, count(DISTINCT e.date) days, min(e.date) first, max(e.date) last,
        (SELECT avg(v) FROM (SELECT date, avg(value) v FROM metric_values WHERE key='mood' GROUP BY date) mv
          WHERE mv.date IN (SELECT e.date FROM entries e WHERE ${m.sql})) mood
      FROM entries e WHERE ${m.sql}`).get(...m.args, ...m.args) as { n: number; days: number; first: string | null; last: string | null; mood: number | null };
    const people = (d.prepare(`SELECT count(DISTINCT ep.person_id) n FROM entries e JOIN entry_people ep ON ep.entry_id=e.id WHERE ${m.sql}`).get(...m.args) as { n: number }).n;
    return { ...c, ...s, people };
  });
}

export function collectionDetail(key: string) {
  const c = db().prepare("SELECT * FROM collections WHERE key=?").get(key) as CollectionRow | undefined;
  if (!c) return null;
  const d = db();
  const m = membership(c);
  const summary = listCollections().find((x) => x.key === key)!;
  const top = (sql: string) => d.prepare(sql.replace("%W", m.sql)).all(...m.args);
  return {
    ...summary,
    topPeople: top(`SELECT p.key, p.name, count(*) n FROM entries e JOIN entry_people x ON x.entry_id=e.id JOIN people p ON p.id=x.person_id WHERE %W GROUP BY p.id ORDER BY n DESC LIMIT 8`) as { key: string; name: string; n: number }[],
    topPlaces: top(`SELECT p.key, p.name, count(*) n FROM entries e JOIN entry_places x ON x.entry_id=e.id JOIN places p ON p.id=x.place_id WHERE %W GROUP BY p.id ORDER BY n DESC LIMIT 8`) as { key: string; name: string; n: number }[],
    tags: top(`SELECT t.name, count(*) n FROM entries e JOIN entry_tags x ON x.entry_id=e.id JOIN tags t ON t.id=x.tag_id WHERE %W GROUP BY t.id ORDER BY n DESC LIMIT 10`) as { name: string; n: number }[],
    moodByDay: top(`SELECT mv.date, avg(mv.value) value FROM metric_values mv JOIN entries e ON e.id=mv.entry_id WHERE mv.key='mood' AND %W GROUP BY mv.date ORDER BY mv.date`) as { date: string; value: number }[],
    manual: (d.prepare("SELECT count(*) n FROM collection_entries WHERE collection_id=?").get(c.id) as { n: number }).n,
  };
}

export function saveCollection(input: { key?: string; name: string; description?: string; date_from?: string | null; date_to?: string | null }): string {
  const d = db();
  const range = (v?: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  if (input.key) {
    d.prepare("UPDATE collections SET name=?, description=?, date_from=?, date_to=? WHERE key=?")
      .run(input.name.trim(), input.description ?? "", range(input.date_from), range(input.date_to), input.key);
    return input.key;
  }
  let key = collectionSlug(input.name);
  for (let i = 2; d.prepare("SELECT 1 FROM collections WHERE key=?").get(key); i++) key = `${collectionSlug(input.name)}-${i}`;
  d.prepare("INSERT INTO collections (key, name, description, date_from, date_to) VALUES (?,?,?,?,?)")
    .run(key, input.name.trim(), input.description ?? "", range(input.date_from), range(input.date_to));
  return key;
}

export function deleteCollection(key: string) {
  db().prepare("DELETE FROM collections WHERE key=?").run(key);
}

/** Collections an entry was hand-picked into, and those that include it through their date range. */
export function entryCollections(entryId: number | null, date: string) {
  const d = db();
  const manual = new Set(entryId ? (d.prepare("SELECT c.key FROM collection_entries ce JOIN collections c ON c.id=ce.collection_id WHERE ce.entry_id=?").all(entryId) as { key: string }[]).map((r) => r.key) : []);
  return (d.prepare("SELECT * FROM collections ORDER BY name").all() as CollectionRow[]).map((c) => ({
    key: c.key, name: c.name,
    manual: manual.has(c.key),
    byDate: !!(c.date_from || c.date_to) && date >= (c.date_from ?? "0000") && date <= (c.date_to ?? "9999"),
  }));
}

export function setEntryCollection(entryId: number, key: string, on: boolean) {
  const d = db();
  if (on) {
    d.prepare("INSERT OR IGNORE INTO collection_entries (collection_id, entry_id) SELECT id, ? FROM collections WHERE key=?").run(entryId, key);
  } else {
    d.prepare("DELETE FROM collection_entries WHERE entry_id=? AND collection_id=(SELECT id FROM collections WHERE key=?)").run(entryId, key);
  }
}
