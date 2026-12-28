import fs from "node:fs";
import path from "node:path";
import { DB_PATH } from "./db";
import { computeMagi, type MagiResult, type MagiSystem } from "./magi";

/**
 * What the desktop widget gets from /api/schism: the three verdicts and the tally, nothing else.
 * No readings, reasons or names, because the endpoint answers without a password.
 * While the diary is open each call recomputes it and saves it next to the diary, so the
 * widget can still show the last verdicts while the diary is locked.
 */
export interface SchismSnapshot extends MagiResult { locked: boolean; at: string | null }

const FILE = path.join(path.dirname(DB_PATH), `${path.basename(DB_PATH, path.extname(DB_PATH))}.schism.json`);
const IDS: MagiSystem["id"][] = ["mind", "body", "bonds"];

function strip(m: MagiResult, locked: boolean, at: string | null): SchismSnapshot {
  return {
    systems: m.systems.map((s) => ({ id: s.id, name: s.name, index: s.index, verdict: s.verdict, readings: [], reasons: [], checks: [] })),
    nominal: m.nominal, judged: m.judged, summary: "", locked, at,
  };
}

/** Compute the verdicts from the open diary and save them for later. */
export function saveSchism(m: MagiResult = computeMagi()): SchismSnapshot {
  const snap = strip(m, false, new Date().toISOString());
  try {
    fs.writeFileSync(FILE, JSON.stringify({ ...snap, locked: true }), { mode: 0o600 });
  } catch (e) {
    console.error("[autocogito] could not save the SCHISM snapshot:", e);
  }
  return snap;
}

/** The last saved verdicts, or three empty votes if there are none. */
export function lastSchism(): SchismSnapshot {
  try {
    const s = JSON.parse(fs.readFileSync(FILE, "utf8")) as SchismSnapshot;
    if (Array.isArray(s.systems)) return strip(s, true, s.at ?? null);
  } catch { /* none yet */ }
  return {
    systems: IDS.map((id, i) => ({ id, name: id.toUpperCase(), index: i + 1, verdict: "nodata", readings: [], reasons: [], checks: [] })),
    nominal: 0, judged: 0, summary: "", locked: true, at: null,
  };
}
