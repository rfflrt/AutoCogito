import { db } from "./db";
import { addDays, today } from "./dates";
import { metricSeries, peopleReminders } from "./repo";

export type Verdict = "nominal" | "watch" | "alert" | "nodata";

export interface Reading { label: string; value: number | null; unit: string; /** recent minus 30-day baseline */ delta?: number | null }

export interface MagiSystem {
  id: "mind" | "body" | "bonds";
  name: string;
  index: number;
  verdict: Verdict;
  readings: Reading[];
  /** plain-language reasons, worst first */
  reasons: string[];
}

export interface MagiResult {
  systems: MagiSystem[];
  nominal: number;
  judged: number;
  summary: string;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const f1 = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

/** Average of a metric over the last `days` days, plus the 8–30 day baseline. */
function window(key: string) {
  const t = today();
  const s = metricSeries(key, addDays(t, -30));
  const recent = s.filter((x) => x.date > addDays(t, -7)).map((x) => x.value);
  const base = s.filter((x) => x.date <= addDays(t, -7)).map((x) => x.value);
  return { recent: avg(recent), base: avg(base), n: recent.length };
}

const diff = (w: { recent: number | null; base: number | null }) => (w.recent !== null && w.base !== null ? w.recent - w.base : null);

function mind(): MagiSystem {
  const mood = window("mood"), energy = window("energy"), stress = window("stress");
  const readings = [
    { label: "Mood", value: mood.recent, unit: "/10", delta: diff(mood) },
    { label: "Energy", value: energy.recent, unit: "/10", delta: diff(energy) },
    { label: "Stress", value: stress.recent, unit: "/10", delta: diff(stress) },
  ];
  if (mood.recent === null) {
    return { id: "mind", name: "MIND", index: 1, verdict: "nodata", readings, reasons: ["No mood logged this week. Add mood:7 to an entry."] };
  }
  const reasons: string[] = [];
  let verdict: Verdict = "nominal";
  const drop = mood.base !== null ? mood.base - mood.recent : 0;
  if (mood.recent <= 4 || drop >= 1.5) {
    verdict = "alert";
    reasons.push(`Mood is ${f1(mood.recent)} this week${mood.base !== null ? `, well below your usual ${f1(mood.base)}` : ""}.`);
  } else if (drop >= 0.6) {
    verdict = "watch";
    reasons.push(`Mood dipped to ${f1(mood.recent)} from your usual ${f1(mood.base!)}.`);
  }
  if (stress.recent !== null && stress.recent >= 7) {
    if (verdict === "nominal") verdict = "watch";
    reasons.push(`Stress is high at ${f1(stress.recent)}.`);
  }
  if (verdict === "nominal") {
    reasons.push(`Mood steady at ${f1(mood.recent)}${mood.base !== null ? ` (usual ${f1(mood.base)})` : ""}.`);
    if (stress.recent !== null) reasons.push(`Stress ${f1(stress.recent)}, within range.`);
  }
  return { id: "mind", name: "MIND", index: 1, verdict, readings, reasons };
}

function body(): MagiSystem {
  const sleep = window("sleep"), steps = window("steps");
  const t = today();
  const activeDays = (db().prepare(`
    SELECT count(DISTINCT date) n FROM (
      SELECT date FROM metric_values WHERE key='workout' AND value > 0 AND date > ?
      UNION SELECT date FROM habit_logs WHERE name IN ('exercise','workout','run','gym') AND done=1 AND date > ?
    )`).get(addDays(t, -7), addDays(t, -7)) as { n: number }).n;
  const readings = [
    { label: "Sleep", value: sleep.recent, unit: "h", delta: diff(sleep) },
    { label: "Active days", value: activeDays, unit: "/7" },
    { label: "Steps", value: steps.recent === null ? null : Math.round(steps.recent), unit: "", delta: diff(steps) },
  ];
  if (sleep.recent === null && steps.recent === null && activeDays === 0) {
    return { id: "body", name: "BODY", index: 2, verdict: "nodata", readings, reasons: ["No sleep or activity logged this week. Try sleep:7.5 or workout:30."] };
  }
  const reasons: string[] = [];
  let verdict: Verdict = "nominal";
  if (sleep.recent !== null && sleep.recent < 5.5) {
    verdict = "alert";
    reasons.push(`Only ${f1(sleep.recent)}h of sleep a night this week.`);
  } else if (sleep.recent !== null && sleep.recent < 6.5) {
    verdict = "watch";
    reasons.push(`Sleep is running low at ${f1(sleep.recent)}h a night.`);
  }
  if (activeDays === 0) {
    if (verdict === "nominal") verdict = "watch";
    reasons.push("No exercise logged in the last 7 days.");
  }
  if (verdict === "nominal") {
    if (sleep.recent !== null) reasons.push(`Sleeping ${f1(sleep.recent)}h a night.`);
    reasons.push(`Active on ${activeDays} of the last 7 days.`);
  }
  return { id: "body", name: "BODY", index: 2, verdict, readings, reasons };
}

function bonds(): MagiSystem {
  const t = today();
  const d = db();
  // distinct people and seen-moments between two dates (exclusive start, inclusive end)
  const span = (from: string, to: string) => d.prepare(`
    SELECT count(DISTINCT ep.person_id) people, count(*) moments
    FROM entry_people ep JOIN entries e ON e.id=ep.entry_id
    WHERE ep.seen=1 AND e.date > ? AND e.date <= ?`).get(from, to) as { people: number; moments: number };
  const week = d.prepare(`
    SELECT p.name, count(*) n FROM entry_people ep JOIN people p ON p.id=ep.person_id JOIN entries e ON e.id=ep.entry_id
    WHERE e.date > ? AND ep.seen=1 GROUP BY p.id ORDER BY n DESC`).all(addDays(t, -7)) as { name: string; n: number }[];
  const moments = week.reduce((a, b) => a + b.n, 0);
  const fortnight = span(addDays(t, -14), t).people;
  // baseline: the average of the three 7-day weeks before this one (days 8–28)
  const weeks = [1, 2, 3].map((i) => span(addDays(t, -7 * (i + 1)), addDays(t, -7 * i)));
  const hasBase = weeks.some((w) => w.moments > 0);
  const basePeople = hasBase ? weeks.reduce((a, w) => a + w.people, 0) / 3 : null;
  const baseMoments = hasBase ? weeks.reduce((a, w) => a + w.moments, 0) / 3 : null;
  const total = (d.prepare("SELECT count(*) n FROM people").get() as { n: number }).n;
  const overdue = peopleReminders(5);
  const closeOverdue = overdue.filter((o) => o.close);
  const readings = [
    { label: "People", value: week.length, unit: "", delta: basePeople === null ? null : week.length - basePeople },
    { label: "Moments", value: moments, unit: "", delta: baseMoments === null ? null : moments - baseMoments },
    { label: "Overdue", value: overdue.length, unit: "" },
  ];
  if (total === 0) {
    return { id: "bonds", name: "BONDS", index: 3, verdict: "nodata", readings, reasons: ["No people logged yet. Mention someone with @Name."] };
  }
  const reasons: string[] = [];
  let verdict: Verdict = "nominal";
  // a relative drop only means something once you usually see a couple of people a week
  const drop = basePeople !== null && basePeople >= 2 ? 1 - week.length / basePeople : null;
  if (fortnight === 0) {
    verdict = "alert";
    reasons.push("You haven't logged time with anyone in two weeks.");
  } else if (drop !== null && drop >= 0.75) {
    verdict = "alert";
    reasons.push(`Only ${week.length} ${week.length === 1 ? "person" : "people"} this week, against your usual ${f1(basePeople!)}.`);
  } else if (drop !== null && drop >= 0.5) {
    verdict = "watch";
    reasons.push(`Fewer people this week: ${week.length}, against your usual ${f1(basePeople!)}.`);
  } else if (drop === null && week.length === 0) {
    verdict = "watch";
    reasons.push("No one logged this week.");
  }
  // overdue only moves the verdict for someone close, or several regulars at once
  if (closeOverdue.length || overdue.length >= 2) {
    if (verdict === "nominal") verdict = "watch";
  }
  if (overdue.length) {
    const o = overdue[0];
    reasons.push(`${o.name}: ${o.since} days since you last met (lately every ${o.avgGap}).${overdue.length > 1 ? ` ${overdue.length - 1} more overdue.` : ""}`);
  }
  if (week.length) reasons.push(`This week: ${week.slice(0, 3).map((w) => w.name).join(", ")}${week.length > 3 ? ` and ${week.length - 3} more` : ""}.`);
  return { id: "bonds", name: "BONDS", index: 3, verdict, readings, reasons };
}

export function computeMagi(): MagiResult {
  const systems = [mind(), body(), bonds()];
  const judged = systems.filter((s) => s.verdict !== "nodata");
  const nominal = judged.filter((s) => s.verdict === "nominal").length;
  const flagged = judged
    .filter((s) => s.verdict !== "nominal")
    .sort((a, b) => (a.verdict === "alert" ? -1 : 0) - (b.verdict === "alert" ? -1 : 0));
  const summary = judged.length === 0
    ? "Not enough data yet. Log mood, sleep and the people you see."
    : flagged.length === 0
      ? "All systems nominal. Keep doing what you're doing."
      : flagged.map((s) => s.reasons[0]).join(" ");
  return { systems, nominal, judged: judged.length, summary };
}
