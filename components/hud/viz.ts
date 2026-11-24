/** Mono instrument: data is white; secondary series step down in grey. */
export const VIZ = ["#f2f2f2", "#9a9a9a", "#cfcfcf", "#6e6e6e", "#f2f2f2"];
export const SURFACE = "#000000";
export const GRID = "rgba(255,255,255,0.1)";
export const AXIS = "#767676";
export const INK2 = "#ababab";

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

/** Sequential: one hue, dim -> bright on the dark surface. */
export function seq(t: number, hue = "#f2f2f2"): string {
  return mix("#1c1c1c", hue, Math.max(0, Math.min(1, t)));
}

/** Mood scale in a mono instrument: dim (low) to bright (high). */
export function div(t: number): string {
  return mix("#2a2a2a", "#f2f2f2", Math.max(0, Math.min(1, t)));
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
