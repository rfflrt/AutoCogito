import { db } from "./db";
import { addDays, today } from "./dates";
import { CLOSE_DAYS, OVERDUE_MIN_DAYS, REGULAR_DAYS, metricSeries, regulars } from "./repo";

export type Verdict = "nominal" | "watch" | "alert" | "nodata";

export interface Reading { label: string; value: number | null; unit: string; /** recent minus 30-day baseline */ delta?: number | null }

/**
 * One rule a core checks. `state` is what it did this time: alert or watch when it fired,
 * pass when it was checked and stayed quiet, skip when there was not enough data to check it.
 */
export type CheckState = "alert" | "watch" | "pass" | "skip";
export interface Check { label: string; rule: string; value: string; state: CheckState }

export interface MagiSystem {
  id: "mind" | "body" | "bonds";
  name: string;
  index: number;
  verdict: Verdict;
  readings: Reading[];
  /** plain-language reasons, worst first */
  reasons: string[];
  /** every rule behind the verdict, fired or not */
  checks: Check[];
}

export interface MagiResult {
  systems: MagiSystem[];
  nominal: number;
  judged: number;
  summary: string;
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const f1 = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
const ACTIVE_HABITS = ["exercise", "workout", "run", "gym"];

/** Average of a metric over the last 7 days, plus the 8–30 day baseline. */
function window(key: string) {
  const t = today();
  const s = metricSeries(key, addDays(t, -30));
  const recent = s.filter((x) => x.date > addDays(t, -7)).map((x) => x.value);
  const base = s.filter((x) => x.date <= addDays(t, -7)).map((x) => x.value);
  return { recent: avg(recent), base: avg(base), n: recent.length, nBase: base.length };
}

const diff = (w: { recent: number | null; base: number | null }) => (w.recent !== null && w.base !== null ? w.recent - w.base : null);

function mind(): MagiSystem {
  const mood = window("mood"), energy = window("energy"), stress = window("stress");
  const readings = [
    { label: "Mood", value: mood.recent, unit: "/10", delta: diff(mood) },
    { label: "Energy", value: energy.recent, unit: "/10", delta: diff(energy) },
    { label: "Stress", value: stress.recent, unit: "/10", delta: diff(stress) },
  ];
  const drop = mood.recent !== null && mood.base !== null ? mood.base - mood.recent : null;
  const checks: Check[] = [
    {
      label: "Mood floor", rule: "Alert if the 7-day average mood is 4 or lower.",
      value: mood.recent === null ? "No mood this week" : `${f1(mood.recent)} over ${mood.n} day${mood.n === 1 ? "" : "s"}`,
      state: mood.recent === null ? "skip" : mood.recent <= 4 ? "alert" : "pass",
    },
    {
      label: "Mood drop", rule: "Alert if mood is 1.5 or more below your baseline (days 8–30). Watch if 0.6 or more.",
      value: drop === null ? (mood.recent === null ? "No mood this week" : "No baseline yet") : `${drop >= 0 ? `${f1(drop)} below` : `${f1(-drop)} above`} your usual ${f1(mood.base!)}`,
      state: drop === null ? "skip" : drop >= 1.5 ? "alert" : drop >= 0.6 ? "watch" : "pass",
    },
    {
      label: "Stress", rule: "Watch if the 7-day average stress is 7 or higher.",
      value: stress.recent === null ? "No stress this week" : `${f1(stress.recent)} over ${stress.n} day${stress.n === 1 ? "" : "s"}`,
      state: stress.recent === null || mood.recent === null ? "skip" : stress.recent >= 7 ? "watch" : "pass",
    },
  ];
  if (mood.recent === null) {
    return { id: "mind", name: "MIND", index: 1, verdict: "nodata", readings, checks, reasons: ["No mood logged this week. Add mood:7 to an entry."] };
  }
  const reasons: string[] = [];
  let verdict: Verdict = "nominal";
  if (mood.recent <= 4 || (drop ?? 0) >= 1.5) {
    verdict = "alert";
    reasons.push(`Mood is ${f1(mood.recent)} this week${mood.base !== null ? `, well below your usual ${f1(mood.base)}` : ""}.`);
  } else if ((drop ?? 0) >= 0.6) {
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
  return { id: "mind", name: "MIND", index: 1, verdict, readings, checks, reasons };
}

/** Days in the last 7 with a workout metric or an exercise habit ticked. */
function activeDates(): string[] {
  const t = today();
  const marks = ACTIVE_HABITS.map(() => "?").join(",");
  return (db().prepare(`
    SELECT DISTINCT date FROM (
      SELECT date FROM metric_values WHERE key='workout' AND value > 0 AND date > ?
      UNION SELECT date FROM habit_logs WHERE name IN (${marks}) AND done=1 AND date > ?
    ) ORDER BY date`).all(addDays(t, -7), ...ACTIVE_HABITS, addDays(t, -7)) as { date: string }[]).map((r) => r.date);
}

function body(): MagiSystem {
  const sleep = window("sleep"), steps = window("steps");
  const activeDays = activeDates().length;
  const readings = [
    { label: "Sleep", value: sleep.recent, unit: "h", delta: diff(sleep) },
    { label: "Active days", value: activeDays, unit: "/7" },
    { label: "Steps", value: steps.recent === null ? null : Math.round(steps.recent), unit: "", delta: diff(steps) },
  ];
  const noData = sleep.recent === null && steps.recent === null && activeDays === 0;
  const checks: Check[] = [
    {
      label: "Sleep", rule: "Alert if the 7-day average is under 5.5h a night. Watch if under 6.5h.",
      value: sleep.recent === null ? "No sleep this week" : `${f1(sleep.recent)}h over ${sleep.n} night${sleep.n === 1 ? "" : "s"}`,
      state: sleep.recent === null ? "skip" : sleep.recent < 5.5 ? "alert" : sleep.recent < 6.5 ? "watch" : "pass",
    },
    {
      label: "Exercise", rule: `Watch if no day in the last 7 has workout:<minutes> or a ticked [x]${ACTIVE_HABITS.join(" / ")} habit.`,
      value: `${activeDays} of 7 days`,
      state: noData ? "skip" : activeDays === 0 ? "watch" : "pass",
    },
    {
      label: "Steps", rule: "Shown on the core only. No rule uses steps.",
      value: steps.recent === null ? "No steps this week" : `${Math.round(steps.recent)} a day`,
      state: "skip",
    },
  ];
  if (noData) {
    return { id: "body", name: "BODY", index: 2, verdict: "nodata", readings, checks, reasons: ["No sleep or activity logged this week. Try sleep:7.5 or workout:30."] };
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
  return { id: "body", name: "BODY", index: 2, verdict, readings, checks, reasons };
}

/** Distinct people and seen-moments between two dates (exclusive start, inclusive end). */
function span(from: string, to: string) {
  return db().prepare(`
    SELECT count(DISTINCT ep.person_id) people, count(*) moments
    FROM entry_people ep JOIN entries e ON e.id=ep.entry_id
    WHERE ep.seen=1 AND e.date > ? AND e.date <= ?`).get(from, to) as { people: number; moments: number };
}

/** This week and the three weeks before it, newest first: the BONDS baseline. */
export function bondWeeks() {
  const t = today();
  return [0, 1, 2, 3].map((i) => ({ from: addDays(t, -7 * (i + 1) + 1), to: addDays(t, -7 * i), ...span(addDays(t, -7 * (i + 1)), addDays(t, -7 * i)) }));
}

function bonds(): MagiSystem {
  const t = today();
  const d = db();
  const week = d.prepare(`
    SELECT p.name, count(*) n FROM entry_people ep JOIN people p ON p.id=ep.person_id JOIN entries e ON e.id=ep.entry_id
    WHERE e.date > ? AND ep.seen=1 GROUP BY p.id ORDER BY n DESC`).all(addDays(t, -7)) as { name: string; n: number }[];
  const moments = week.reduce((a, b) => a + b.n, 0);
  const fortnight = span(addDays(t, -14), t).people;
  // baseline: the average of the three 7-day weeks before this one (days 8–28)
  const weeks = bondWeeks().slice(1);
  const hasBase = weeks.some((w) => w.moments > 0);
  const basePeople = hasBase ? weeks.reduce((a, w) => a + w.people, 0) / 3 : null;
  const baseMoments = hasBase ? weeks.reduce((a, w) => a + w.moments, 0) / 3 : null;
  const total = (d.prepare("SELECT count(*) n FROM people").get() as { n: number }).n;
  const overdue = regulars().filter((p) => p.overdue);
  const closeOverdue = overdue.filter((o) => o.close);
  const readings = [
    { label: "People", value: week.length, unit: "", delta: basePeople === null ? null : week.length - basePeople },
    { label: "Moments", value: moments, unit: "", delta: baseMoments === null ? null : moments - baseMoments },
    { label: "Overdue", value: overdue.length, unit: "" },
  ];
  // a relative drop only means something once you usually see a couple of people a week
  const drop = basePeople !== null && basePeople >= 2 ? 1 - week.length / basePeople : null;
  const names = (xs: { name: string }[]) => xs.map((x) => x.name).join(", ");
  const checks: Check[] = [
    {
      label: "Anyone at all", rule: "Alert if no one was logged with @Name in the last 14 days.",
      value: `${fortnight} ${fortnight === 1 ? "person" : "people"} in 14 days`,
      state: total === 0 ? "skip" : fortnight === 0 ? "alert" : "pass",
    },
    {
      label: "People this week", rule: "Against the average of the 3 weeks before: alert if down 75% or more, watch if down 50%. Only counts once that average is 2+ people. With no baseline at all, watch if no one this week.",
      value: basePeople === null
        ? `${week.length} this week, no baseline yet`
        : `${week.length} this week vs usual ${f1(basePeople)}${drop === null ? " (under 2, rule off)" : drop > 0 ? `, down ${Math.round(drop * 100)}%` : ""}`,
      state: total === 0 || fortnight === 0 ? "skip"
        : drop !== null ? (drop >= 0.75 ? "alert" : drop >= 0.5 ? "watch" : "pass")
        : week.length === 0 ? "watch" : "pass",
    },
    {
      label: "Close person overdue", rule: `Watch if someone you saw on ${CLOSE_DAYS}+ days in the last 90 has gone twice their usual gap (at least ${OVERDUE_MIN_DAYS} days) without you.`,
      value: closeOverdue.length ? names(closeOverdue) : "None",
      state: total === 0 ? "skip" : closeOverdue.length ? "watch" : "pass",
    },
    {
      label: "Regulars overdue", rule: `Watch if 2 or more regulars (${REGULAR_DAYS}+ days in the last 90) are overdue.`,
      value: overdue.length ? `${overdue.length}: ${names(overdue)}` : "None",
      state: total === 0 ? "skip" : overdue.length >= 2 ? "watch" : "pass",
    },
  ];
  if (total === 0) {
    return { id: "bonds", name: "BONDS", index: 3, verdict: "nodata", readings, checks, reasons: ["No people logged yet. Mention someone with @Name."] };
  }
  const reasons: string[] = [];
  let verdict: Verdict = "nominal";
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
  return { id: "bonds", name: "BONDS", index: 3, verdict, readings, checks, reasons };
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

/** The raw numbers the cores looked at, day by day, for the last 30 days. */
export function magiDays() {
  const t = today();
  const from = addDays(t, -30);
  const keys = ["mood", "energy", "stress", "sleep", "steps", "workout"] as const;
  const series = Object.fromEntries(keys.map((k) => [k, new Map(metricSeries(k, from).map((x) => [x.date, x.value]))]));
  const active = new Set(activeDates());
  const days: { date: string; recent: boolean; active: boolean; v: Record<(typeof keys)[number], number | null> }[] = [];
  for (let i = 0; i <= 30; i++) {
    const date = addDays(t, -i);
    days.push({ date, recent: date > addDays(t, -7), active: active.has(date), v: Object.fromEntries(keys.map((k) => [k, series[k].get(date) ?? null])) as Record<(typeof keys)[number], number | null> });
  }
  return days;
}
