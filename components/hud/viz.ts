/** Shared chart colors (validated categorical palette on #000; orange leads). */
export const VIZ = ["#e0650f", "#c650d9", "#3aa04a", "#5b6ff0", "#0aa2c0"];
export const SURFACE = "#000000";
export const GRID = "rgba(255,122,0,0.14)";
export const AXIS = "#8a8275";
export const INK2 = "#bdb6a9";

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
export function seq(t: number, hue = "#ff7a00"): string {
  return mix("#2b1400", hue, Math.max(0, Math.min(1, t)));
}

/** Diverging: purple (low) — neutral grey — orange (high). */
export function div(t: number): string {
  const mid = "#3d3a35";
  if (t < 0.5) return mix("#9a5cf0", mid, t / 0.5);
  return mix(mid, "#ff7a00", (t - 0.5) / 0.5);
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
