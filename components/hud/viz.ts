/** Bone white for primary data, amber for secondary/"watch", crimson for emphasis and alerts. */
export const DATA = "#c5e09b";
export const AMBER = "#f0c050";
export const SIG = "#ff6a3d";
export const BAD = "#ff3b3b";
export const VIZ = [DATA, AMBER, SIG, "#7f8c7a", DATA];
export const SURFACE = "#0e1310";
export const GRID = "rgba(197,224,155,0.08)";
export const AXIS = "#5f6a60";
export const INK2 = "#9aa596";

function hexToRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const c = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, "0");
  return `#${c(r1, r2)}${c(g1, g2)}${c(b1, b2)}`;
}

/** Sequential: dim -> bone on the dark surface. */
export function seq(t: number, hue = DATA): string {
  return mix("#151c17", hue, Math.max(0, Math.min(1, t)));
}

/** Mood scale for matrices: dark -> bone. */
export function div(t: number): string {
  return mix("#18201a", DATA, Math.max(0, Math.min(1, t)));
}

/**
 * Calendar tint for a 1–10 mood: low days glow red, steady days stay dark, high days glow bone.
 * Returns a translucent fill so the grid keeps its depth.
 */
export function moodTint(mood: number): string {
  if (mood <= 5) return `rgba(255,106,61,${(0.16 + (5 - mood) * 0.07).toFixed(2)})`;
  if (mood < 7) return "rgba(197,224,155,0.07)";
  return `rgba(197,224,155,${(0.1 + (mood - 7) * 0.06).toFixed(2)})`;
}

/** Map a metric value to [0,1] using its definition range or observed range. */
export function norm(v: number, min: number, max: number): number {
  return max === min ? 0.5 : (v - min) / (max - min);
}

export function fmtNum(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  if (Math.abs(v) >= 1000) return Math.round(v).toLocaleString("en-GB");
  return Number.isInteger(v) ? String(v) : v.toFixed(digits);
}

export const pad2 = (n: number) => String(Math.round(n)).padStart(2, "0");
