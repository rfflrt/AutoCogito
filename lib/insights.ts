import { db } from "./db";
import { addDays, parseYmd } from "./dates";
import { dailyMetricTable, metricDefs, type MetricDef } from "./repo";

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
      ["person", `SELECT p.name, e.date FROM entry_people x JOIN people p ON p.id=x.person_id JOIN entries e ON e.id=x.entry_id`],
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
