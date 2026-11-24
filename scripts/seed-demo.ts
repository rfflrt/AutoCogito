/**
 * Generates ~150 days of fake diary entries into data/demo.db so every chart has data.
 * Run: npm run seed:demo   then   npm run dev:demo
 */
import fs from "node:fs";
import path from "node:path";

const target = path.resolve(process.env.DIARY_DB ?? "data/demo.db");
if (path.basename(target) === "diary.db" && !process.argv.includes("--force")) {
  console.error("Refusing to seed demo data into your real diary (diary.db). Use DIARY_DB=data/demo.db.");
  process.exit(1);
}
process.env.DIARY_DB = target;
for (const ext of ["", "-wal", "-shm"]) fs.rmSync(target + ext, { force: true });

async function main() {
  const { saveEntry, updatePlace, updatePerson } = await import("../lib/repo");
  const { addDays, today, parseYmd } = await import("../lib/dates");

  let seed = 42;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const chance = (p: number) => rnd() < p;

  const people = [
    { tag: "@Ana", boost: 1.2, p: 0.35 },
    { tag: "@Miguel", boost: 0.6, p: 0.25 },
    { tag: "@Beatriz", boost: 0.9, p: 0.15 },
    { tag: "@Tiago", boost: -0.4, p: 0.2 },
    { tag: "@Mom", boost: 0.5, p: 0.12 },
    { tag: "@Rui", boost: 0.3, p: 0.08 },
    { tag: "@Sofia", boost: 0.7, p: 0.1 },
  ];
  const places = [
    { tag: "!Office", lat: 38.7369, lng: -9.1427, p: 0.45, boost: -0.4 },
    { tag: "!Home", lat: 38.7223, lng: -9.1393, p: 0.5, boost: 0 },
    { tag: "!Gym", lat: 38.7300, lng: -9.1500, p: 0, boost: 0.3 },
    { tag: "!Cafe-Luso", lat: 38.7110, lng: -9.1440, p: 0.15, boost: 0.4 },
    { tag: "!Belem", lat: 38.6979, lng: -9.2063, p: 0.05, boost: 0.8 },
    { tag: "!Parque-Eduardo-VII", lat: 38.7289, lng: -9.1530, p: 0.08, boost: 0.6 },
    { tag: "!Sintra", lat: 38.7976, lng: -9.3906, p: 0.02, boost: 1.0 },
  ];
  const openers = [
    "Slow start today.", "Woke up before the alarm.", "Rainy morning, stayed in for a while.",
    "Busy day.", "Pretty calm day overall.", "Felt sharp from the first coffee.", "Long day, a bit drained.",
    "Productive morning, lazy afternoon.", "Weird dream last night.", "Sunny, finally.",
  ];
  const work = [
    "Shipped the dashboard refactor #work.", "Too many meetings #work.", "Deep work block on the API #work.",
    "Pair-programmed most of the afternoon #work.", "Planning for next sprint #work.", "Fixed a nasty bug #work #win.",
  ];
  const social = [
    "Dinner with {p}.", "Coffee with {p} at {l}.", "Long call with {p}.", "Walked around {l} with {p}.",
    "{p} came over, we cooked #food.", "Lunch with {p} #food.",
  ];
  const extras = [
    "Read a few chapters #reading.", "Started a new book #reading.", "Watched a film #movies.", "Played guitar for a bit #music.",
    "Cleaned the apartment.", "Thought about the trip next month #travel.", "Tried a new recipe #food.", "Spent too long on my phone.",
    "Wrote some ideas for the side project #sideproject.", "Meditated before bed.",
  ];

  const start = addDays(today(), -150);
  let prevSleep = 7;
  for (let i = 0; i <= 150; i++) {
    const date = addDays(start, i);
    if (chance(0.08)) continue; // missed day
    const dow = parseYmd(date).getDay();
    const weekend = dow === 0 || dow === 6;

    const sleep = clamp(Math.round((6.8 + (weekend ? 0.9 : 0) + (rnd() - 0.5) * 2.4) * 4) / 4, 4, 10);
    const workoutMin = chance(weekend ? 0.55 : 0.4) ? pick([20, 30, 45, 60]) : 0;
    const meditate = chance(0.5);
    const read = chance(0.45);
    const met = people.filter((p) => chance(p.p * (weekend ? 1.6 : 1)));
    const at = places.filter((p) => chance(p.p * (weekend && p.tag === "!Office" ? 0.05 : 1)));
    if (workoutMin) at.push(places[2]);

    let mood = 5.4 + (prevSleep - 7) * 0.55 + (workoutMin ? 0.8 : 0) + (meditate ? 0.4 : 0) + (weekend ? 0.5 : 0) + (rnd() - 0.5) * 2.4;
    for (const p of met) mood += p.boost;
    for (const l of at) mood += l.boost;
    mood = clamp(Math.round(mood), 1, 10);
    const energy = clamp(Math.round(4 + (sleep - 7) * 0.8 + (workoutMin ? 0.7 : 0) + (rnd() - 0.5) * 3), 1, 10);
    const stress = clamp(Math.round(5 - (weekend ? 2 : 0) + (at.includes(places[0]) ? 1.5 : 0) - (meditate ? 0.8 : 0) + (rnd() - 0.5) * 3), 1, 10);
    const steps = Math.round((4500 + (workoutMin ? 4500 : 0) + rnd() * 5000) / 10) * 10;
    const screen = Math.round((weekend ? 4.5 : 3) + rnd() * 3) * 0.5 + 1;
    const spent = Math.round(rnd() * (weekend ? 60 : 25) * 100) / 100;
    const focus = weekend ? 0 : Math.round((2 + rnd() * 4) * 2) / 2;
    prevSleep = sleep;

    const lines: string[] = [pick(openers)];
    const atOffice = at.includes(places[0]);
    const friends = met.filter((p) => p.tag !== "@Tiago" || !atOffice);
    if (!weekend) {
      // the work moment is one paragraph; Tiago is a coworker
      let w = pick(work);
      if (atOffice) w += met.some((p) => p.tag === "@Tiago") ? " Lunch with @Tiago at !Office." : " Worked from !Office.";
      lines.push(w);
    }
    if (friends.length >= 2 && chance(0.6)) {
      const l = at.find((x) => x.tag !== "!Office" && x.tag !== "!Gym") ?? pick(places.slice(3));
      lines.push(pick(["Dinner with {a} and {b} at {l} #food.", "Met {a} and {b} at {l}.", "Long walk around {l} with {a} and {b}."])
        .replace("{a}", friends[0].tag).replace("{b}", friends[1].tag).replace("{l}", l.tag));
      if (!at.includes(l)) at.push(l);
    } else {
      for (const p of friends.slice(0, 2)) {
        const l = at.find((x) => x.tag !== "!Office" && x.tag !== "!Gym") ?? pick(places.slice(3));
        lines.push(pick(social).replace("{p}", p.tag).replace("{l}", l.tag));
        if (!at.includes(l)) at.push(l);
      }
    }
    if (workoutMin) lines.push(`${pick(["Ran", "Lifted", "Swam", "Cycled"])} at !Gym #fitness.`);
    if (chance(0.6)) lines.push(pick(extras));
    if (mood >= 8) lines.push(pick(["Really good day.", "Grateful for today #gratitude.", "Felt great."]));
    if (mood <= 3) lines.push(pick(["Rough one.", "Not my best day.", "Tired and grumpy."]));

    const data = [
      `mood:${mood}`, `energy:${energy}`, `stress:${stress}`, `sleep:${sleep}`, `sleepq:${clamp(Math.round(sleep - 4 + (rnd() - 0.5) * 2), 1, 5)}`,
      `steps:${steps}`, workoutMin ? `workout:${workoutMin}` : "", `screen:${screen}`, `spent:${spent}`, focus ? `focus:${focus}` : "",
      `water:${(1 + Math.round(rnd() * 4) * 0.5).toFixed(1)}`,
      `[${meditate ? "x" : " "}]meditate`, `[${read ? "x" : " "}]read`, `[${workoutMin ? "x" : " "}]exercise`,
    ].filter(Boolean).join(" ");

    // each moment is its own paragraph, so links only form between things that actually happened together
    saveEntry({ date, body: `${lines.join("\n\n")}\n\n${data}` });
  }

  for (const p of places) updatePlace(p.tag.slice(1).toLowerCase(), { lat: p.lat, lng: p.lng });
  updatePerson("ana", { notes: "Best friend since uni. Loves climbing. Birthday 14 March." });
  updatePerson("mom", { notes: "Call on Sundays." });
  console.log(`Seeded demo diary at ${target}`);
}

main();
