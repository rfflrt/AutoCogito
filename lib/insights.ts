import { db } from "./db";
import { addDays, parseYmd } from "./dates";
import { dailyMetricTable, heatmapData, metricDefs, type MetricDef } from "./repo";

export interface Insight {
  kind: "correlation" | "lagged" | "habit" | "person" | "place" | "weekday";
  title: string;
  detail: string;
  strength: number; // 0..1 for sorting / meter
  direction: "up" | "down";
  n: number;
}

function pearson(xs: number[], ys: number[]): number {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
}

const word = (r: number) => (Math.abs(r) > 0.5 ? "strongly" : Math.abs(r) > 0.3 ? "clearly" : "slightly");
const MIN_DAYS = 10;

/**
 * Exist.io-style findings. These are associations in your own data, not causes.
 */
export function computeInsights(): Insight[] {
  const table = dailyMetricTable();
  const defs = metricDefs().filter((d) => d.type !== "text");
  const byKey = new Map(defs.map((d) => [d.key, d]));
  const label = (k: string) => (byKey.get(k)?.label ?? k).toLowerCase();
  const keys = [...new Set([...table.values()].flatMap((r) => Object.keys(r)))].filter((k) => byKey.has(k));
  const out: Insight[] = [];

  // same-day correlations between metrics
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      const a = keys[i], b = keys[j];
      const xs: number[] = [], ys: number[] = [];
      for (const row of table.values()) if (a in row && b in row) { xs.push(row[a]); ys.push(row[b]); }
      if (xs.length < MIN_DAYS) continue;
      const r = pearson(xs, ys);
      if (Math.abs(r) < 0.25) continue;
      out.push({
        kind: "correlation",
        title: `${cap(label(a))} & ${label(b)}`,
        detail: `Higher ${label(a)} ${word(r)} goes with ${r > 0 ? "higher" : "lower"} ${label(b)} on the same day.`,
        strength: Math.abs(r), direction: r > 0 ? "up" : "down", n: xs.length,
      });
    }
  }

  // yesterday's sleep/workout/etc -> today's mood/energy
  for (const a of ["sleep", "sleepq", "workout", "steps", "screen", "spent"]) {
    for (const b of ["mood", "energy", "stress"]) {
      if (!byKey.has(a) || !byKey.has(b)) continue;
      const xs: number[] = [], ys: number[] = [];
      for (const [date, row] of table) {
        const prev = table.get(addDays(date, -1));
        if (prev && a in prev && b in row) { xs.push(prev[a]); ys.push(row[b]); }
      }
      if (xs.length < MIN_DAYS) continue;
      const r = pearson(xs, ys);
      if (Math.abs(r) < 0.25) continue;
      out.push({
        kind: "lagged",
        title: `${cap(label(a))} → next-day ${label(b)}`,
        detail: `Higher ${label(a)} ${word(r)} goes with ${r > 0 ? "higher" : "lower"} ${label(b)} the next day.`,
        strength: Math.abs(r), direction: r > 0 ? "up" : "down", n: xs.length,
      });
    }
  }

  const mood = moodByDate(table);
  if (mood.size >= MIN_DAYS) {
    const all = [...mood.values()];
    const base = avg(all);
    const spread = sd(all) || 1;

    // habits
    const habits = db().prepare(`SELECT date, name, max(done) done FROM habit_logs GROUP BY date, name`).all() as { date: string; name: string; done: number }[];
    const byHabit = groupBy(habits, (h) => h.name);
    for (const [name, rows] of byHabit) {
      const on = rows.filter((r) => r.done && mood.has(r.date)).map((r) => mood.get(r.date)!);
      const off = rows.filter((r) => !r.done && mood.has(r.date)).map((r) => mood.get(r.date)!);
      if (on.length < 4 || off.length < 4) continue;
      pushDiff(out, "habit", `Habit: ${name}`, `when you do ${name}`, avg(on) - avg(off), spread, on.length + off.length, "than when you skip it");
    }

    // people & places
    for (const [kind, sql] of [
      ["person", `SELECT p.name, e.date FROM entry_people x JOIN people p ON p.id=x.person_id JOIN entries e ON e.id=x.entry_id WHERE x.seen=1`],
      ["place", `SELECT p.name, e.date FROM entry_places x JOIN places p ON p.id=x.place_id JOIN entries e ON e.id=x.entry_id`],
    ] as const) {
      const rows = db().prepare(sql).all() as { name: string; date: string }[];
      for (const [name, rs] of groupBy(rows, (r) => r.name)) {
        const dates = new Set(rs.map((r) => r.date));
        const on = [...dates].filter((d) => mood.has(d)).map((d) => mood.get(d)!);
        if (on.length < 4) continue;
        const prefix = kind === "person" ? `Days with ${name}` : `Days at ${name}`;
        pushDiff(out, kind, prefix, kind === "person" ? `on days with ${name}` : `on days at ${name}`, avg(on) - base, spread, on.length, "than your average");
      }
    }

    // weekday
    const wd = groupBy([...mood], ([d]) => parseYmd(d).getDay());
    const names = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
    for (const [w, rs] of wd) {
      if (rs.length < 4) continue;
      pushDiff(out, "weekday", names[w], `on ${names[w]}`, avg(rs.map((r) => r[1])) - base, spread, rs.length, "than average");
    }
  }

  return out.sort((a, b) => b.strength - a.strength);
}

function pushDiff(out: Insight[], kind: Insight["kind"], title: string, when: string, diff: number, spread: number, n: number, vs: string) {
  const effect = Math.abs(diff) / spread;
  if (effect < 0.3) return;
  out.push({
    kind, title,
    detail: `Your mood is ${Math.abs(diff).toFixed(1)} points ${diff > 0 ? "higher" : "lower"} ${when} ${vs}.`,
    strength: Math.min(1, effect / 1.5), direction: diff > 0 ? "up" : "down", n,
  });
}

function moodByDate(table: Map<string, Record<string, number>>) {
  const m = new Map<string, number>();
  for (const [d, row] of table) if ("mood" in row) m.set(d, row.mood);
  return m;
}
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const sd = (xs: number[]) => { const m = avg(xs); return Math.sqrt(avg(xs.map((x) => (x - m) ** 2))); };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function groupBy<T, K>(xs: T[], f: (x: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const x of xs) { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k)!.push(x); }
  return m;
}

/** Scatter points for two metrics on the same day. */
export function scatter(a: string, b: string) {
  const out: { date: string; x: number; y: number }[] = [];
  for (const [date, row] of dailyMetricTable()) if (a in row && b in row) out.push({ date, x: row[a], y: row[b] });
  const r = out.length >= 3 ? pearson(out.map((p) => p.x), out.map((p) => p.y)) : null;
  return { points: out, r };
}

export type { MetricDef };

/**
 * Data for the Insights screen panels. Everything is an association over the given window.
 */
export function insightPanels(days = 90) {
  const all = dailyMetricTable();
  const end = [...all.keys()].sort().pop() ?? "";
  const from = end ? addDays(end, -days + 1) : "";
  const table = new Map([...all].filter(([d]) => d >= from));
  const mood = moodByDate(table);
  const base = mood.size ? avg([...mood.values()]) : null;

  // 01: sleep (yesterday) vs mood (today)
  const sleepPts: { date: string; x: number; y: number }[] = [];
  for (const [date, row] of table) {
    const prev = table.get(addDays(date, -1));
    if (prev && "sleep" in prev && "mood" in row) sleepPts.push({ date, x: prev.sleep, y: row.mood });
  }
  const sleepR = sleepPts.length >= 3 ? pearson(sleepPts.map((p) => p.x), sleepPts.map((p) => p.y)) : null;

  // 02: yesterday's X -> today's mood, as a signed mood difference (above vs below X's median)
  const lagged: { label: string; cut: string; diff: number; n: number }[] = [];
  const defs = new Map(metricDefs().map((d) => [d.key, d]));
  for (const key of new Set([...table.values()].flatMap((r) => Object.keys(r)))) {
    if (key === "mood" || defs.get(key)?.type === "text") continue;
    const pairs: [number, number][] = [];
    for (const [date, row] of table) {
      const prev = table.get(addDays(date, -1));
      if (prev && key in prev && "mood" in row) pairs.push([prev[key], row.mood]);
    }
    if (pairs.length < MIN_DAYS) continue;
    const xs = pairs.map((p) => p[0]).sort((a, b) => a - b);
    const med = xs[Math.floor(xs.length / 2)];
    const hi = pairs.filter((p) => p[0] > med).map((p) => p[1]);
    const lo = pairs.filter((p) => p[0] <= med).map((p) => p[1]);
    if (hi.length < 4 || lo.length < 4) continue;
    const label = defs.get(key)?.label ?? key;
    lagged.push({ label, cut: `${Number.isInteger(med) ? med : med.toFixed(1)}${defs.get(key)?.unit === "h" ? "h" : ""}`, diff: avg(hi) - avg(lo), n: pairs.length });
  }
  lagged.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));

  // 03: habits, mood on done vs missed days
  const habitRows = db().prepare(`SELECT date, name, max(done) done FROM habit_logs WHERE date >= ? GROUP BY date, name`).all(from) as { date: string; name: string; done: number }[];
  const habits = [...groupBy(habitRows, (h) => h.name)].map(([name, rs]) => {
    const on = rs.filter((r) => r.done && mood.has(r.date)).map((r) => mood.get(r.date)!);
    const off = rs.filter((r) => !r.done && mood.has(r.date)).map((r) => mood.get(r.date)!);
    return { name, done: on.length ? avg(on) : null, missed: off.length ? avg(off) : null, n: on.length + off.length };
  }).filter((h) => h.n >= 6).sort((a, b) => b.n - a.n);

  // 04: people & places vs baseline
  const MIN_SHARED = 5;
  const social: { label: string; kind: "person" | "place"; key: string; diff: number; n: number }[] = [];
  for (const [kind, sql] of [
    ["person", `SELECT p.key, p.name, e.date FROM entry_people x JOIN people p ON p.id=x.person_id JOIN entries e ON e.id=x.entry_id WHERE e.date >= ? AND x.seen=1`],
    ["place", `SELECT p.key, p.name, e.date FROM entry_places x JOIN places p ON p.id=x.place_id JOIN entries e ON e.id=x.entry_id WHERE e.date >= ?`],
  ] as const) {
    const rows = db().prepare(sql).all(from) as { key: string; name: string; date: string }[];
    for (const [key, rs] of groupBy(rows, (r) => r.key)) {
      const on = [...new Set(rs.map((r) => r.date))].filter((d) => mood.has(d)).map((d) => mood.get(d)!);
      if (on.length < MIN_SHARED || base === null) continue;
      social.push({ label: rs[0].name, kind, key, diff: avg(on) - base, n: on.length });
    }
  }
  social.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));

  // 05: weekday rhythm (Mon..Sun)
  const wd = Array.from({ length: 7 }, (_, i) => {
    const w = (i + 1) % 7;
    const xs = [...mood].filter(([d]) => parseYmd(d).getDay() === w).map(([, v]) => v);
    return { label: "MTWTFSS"[i], value: xs.length ? avg(xs) : null };
  });

  return { days, pairedDays: sleepPts.length, sleepPts, sleepR, lagged: lagged.slice(0, 5), habits: habits.slice(0, 4), social: social.slice(0, 5), weekday: wd, base, minShared: MIN_SHARED };
}

/**
 * Deeper readouts for the Insights screen, beyond the headline panels.
 * Same caveat as everything here: associations in your own data, not causes.
 */
export function insightExtras(days = 90) {
  const all = dailyMetricTable();
  const end = [...all.keys()].sort().pop() ?? "";
  const from = end ? addDays(end, -days + 1) : "";
  const table = new Map([...all].filter(([d]) => d >= from));
  const mood = moodByDate(table);
  const base = mood.size ? avg([...mood.values()]) : null;
  const defs = metricDefs().filter((d) => d.type !== "text");

  // correlation matrix: same-day r between every pair of numeric metrics with enough overlap
  const keys = defs.map((d) => d.key).filter((k) => [...table.values()].filter((r) => k in r).length >= MIN_DAYS);
  const matrix = keys.map((a) => keys.map((b) => {
    if (a === b) return { r: 1, n: 0 };
    const xs: number[] = [], ys: number[] = [];
    for (const row of table.values()) if (a in row && b in row) { xs.push(row[a]); ys.push(row[b]); }
    return xs.length >= MIN_DAYS ? { r: pearson(xs, ys), n: xs.length } : { r: null, n: xs.length };
  }));
  const labels = keys.map((k) => defs.find((d) => d.key === k)!.label);

  // mood distribution
  const moods = [...mood.values()];
  const bins = Array.from({ length: 10 }, (_, i) => moods.filter((m) => Math.round(m) === i + 1).length);
  const distribution = moods.length
    ? { bins, mean: avg(moods), sd: sd(moods), good: moods.filter((m) => m >= 7).length / moods.length, low: moods.filter((m) => m <= 4).length / moods.length, n: moods.length }
    : null;

  // topics vs mood
  const tagRows = db().prepare(`SELECT t.name, e.date FROM entry_tags x JOIN tags t ON t.id=x.tag_id JOIN entries e ON e.id=x.entry_id WHERE e.date >= ?`).all(from) as { name: string; date: string }[];
  const topics = base === null ? [] : [...groupBy(tagRows, (r) => r.name)].map(([name, rs]) => {
    const on = [...new Set(rs.map((r) => r.date))].filter((d) => mood.has(d)).map((d) => mood.get(d)!);
    return { name, diff: on.length ? avg(on) - base : 0, n: on.length };
  }).filter((t) => t.n >= 5).sort((a, b) => b.diff - a.diff);

  // social battery: mood by number of people you were with that day (~mentions don't count)
  const peopleByDay = db().prepare(`SELECT e.date, count(DISTINCT ep.person_id) n FROM entries e LEFT JOIN entry_people ep ON ep.entry_id=e.id AND ep.seen=1
    WHERE e.date >= ? GROUP BY e.date`).all(from) as { date: string; n: number }[];
  const social = ["0", "1", "2", "3+"].map((label, i) => {
    const xs = peopleByDay.filter((r) => (i === 3 ? r.n >= 3 : r.n === i) && mood.has(r.date)).map((r) => mood.get(r.date)!);
    return { label, mood: xs.length ? avg(xs) : null, n: xs.length };
  });

  // momentum: last 30 days vs the 30 before, every numeric metric
  const cut = end ? addDays(end, -29) : "", cut2 = end ? addDays(end, -59) : "";
  const momentum = defs.map((d) => {
    const recent: number[] = [], prev: number[] = [];
    for (const [date, row] of all) {
      if (!(d.key in row)) continue;
      if (date >= cut) recent.push(row[d.key]);
      else if (date >= cut2) prev.push(row[d.key]);
    }
    if (recent.length < 5 || prev.length < 5) return null;
    const r = avg(recent), p = avg(prev);
    const spread = sd([...recent, ...prev]) || 1;
    return { key: d.key, label: d.label, unit: d.unit, recent: r, prev: p, delta: r - p, effect: (r - p) / spread, higher: !!d.higher_is_better };
  }).filter((x): x is NonNullable<typeof x> => x !== null).sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));

  // best and worst days, and what the best (or worst) days had in common
  const ranked = [...mood].sort((a, b) => b[1] - a[1]);
  const best = ranked.slice(0, 5), worst = ranked.slice(-5).reverse();
  const entitiesOn = db().prepare(`
    SELECT 'person' kind, p.name label FROM entries e JOIN entry_people x ON x.entry_id=e.id AND x.seen=1 JOIN people p ON p.id=x.person_id WHERE e.date=?
    UNION SELECT 'place', p.name FROM entries e JOIN entry_places x ON x.entry_id=e.id JOIN places p ON p.id=x.place_id WHERE e.date=?
    UNION SELECT 'tag', t.name FROM entries e JOIN entry_tags x ON x.entry_id=e.id JOIN tags t ON t.id=x.tag_id WHERE e.date=?`);
  const threads = (dates: string[]) => {
    const count = new Map<string, { kind: string; label: string; n: number }>();
    for (const d of dates) {
      for (const r of entitiesOn.all(d, d, d) as { kind: string; label: string }[]) {
        const k = `${r.kind}:${r.label}`;
        count.set(k, { ...r, n: (count.get(k)?.n ?? 0) + 1 });
      }
    }
    return [...count.values()].filter((c) => c.n >= 2).sort((a, b) => b.n - a.n).slice(0, 5);
  };
  const extremes = { best: best.map(([date, m]) => ({ date, mood: m })), worst: worst.map(([date, m]) => ({ date, mood: m })), bestThreads: threads(best.map((b) => b[0])), worstThreads: threads(worst.map((w) => w[0])) };

  // habit x weekday completion (Mon..Sun)
  const habitRows = db().prepare(`SELECT date, name, max(done) done FROM habit_logs WHERE date >= ? GROUP BY date, name`).all(from) as { date: string; name: string; done: number }[];
  const habitWeek = [...groupBy(habitRows, (h) => h.name)].map(([name, rs]) => ({
    name,
    rates: Array.from({ length: 7 }, (_, i) => {
      const w = (i + 1) % 7;
      const xs = rs.filter((r) => parseYmd(r.date).getDay() === w);
      return xs.length ? xs.filter((r) => r.done).length / xs.length : null;
    }),
    n: rs.length,
  })).filter((h) => h.n >= 10).sort((a, b) => b.n - a.n).slice(0, 6);

  // writing vs mood, and the longest run of good days
  const words = new Map(heatmapData(from).map((h) => [h.date, h.words]));
  const paired = [...mood].filter(([d]) => words.has(d)).map(([d, m]) => [words.get(d)!, m] as const);
  const goodW = paired.filter(([, m]) => m >= 7).map(([w]) => w), lowW = paired.filter(([, m]) => m <= 4).map(([w]) => w);
  let longest = 0, run = 0, prevDate: string | null = null, longestEnd = "";
  for (const [d, m] of [...mood].sort((a, b) => a[0].localeCompare(b[0]))) {
    run = m >= 7 ? (prevDate && addDays(prevDate, 1) === d && run > 0 ? run + 1 : 1) : 0;
    if (run > longest) { longest = run; longestEnd = d; }
    prevDate = d;
  }
  const writing = {
    good: goodW.length ? avg(goodW) : null, low: lowW.length ? avg(lowW) : null,
    r: paired.length >= MIN_DAYS ? pearson(paired.map((p) => p[0]), paired.map((p) => p[1])) : null,
    longestGood: longest, longestGoodEnd: longestEnd,
  };

  return { labels, keys, matrix, distribution, topics, social, momentum, extremes, habitWeek, writing };
}
