"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, daysBetween, fmtDate } from "@/lib/dates";
import { fmtNum } from "./viz";

export interface Strip {
  key: string;
  label: string;
  unit: string;
  domain: [number, number] | null;
  data: { date: string; value: number }[];
}

const RANGES = [30, 90, 180];
const STRIP_H = 72;
const LEFT = 104;
const RIGHT = 132;
const BLUE = "#4d8dff";

/** Stacked oscilloscope strips with one shared crosshair. */
export function SyncMonitor({ strips, end }: { strips: Strip[]; end: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(900);
  const [range, setRange] = useState(90);
  const [hover, setHover] = useState<string | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const start = addDays(end, -(range - 1));
  const plotW = Math.max(120, w - LEFT - RIGHT);
  const x = (d: string) => LEFT + (daysBetween(start, d) / (range - 1)) * plotW;
  const H = strips.length * STRIP_H;

  const prepared = useMemo(() => strips.map((s) => {
    const pts = s.data.filter((p) => p.date >= start && p.date <= end);
    const vals = pts.map((p) => p.value);
    const lo = s.domain ? s.domain[0] : Math.min(...vals);
    const hi = s.domain ? s.domain[1] : Math.max(...vals);
    const byDate = new Map(pts.map((p) => [p.date, p.value]));
    const last7 = pts.filter((p) => p.date > addDays(end, -7)).map((p) => p.value);
    return { ...s, pts, lo, hi: hi === lo ? lo + 1 : hi, byDate, avg7: last7.length ? last7.reduce((a, b) => a + b, 0) / last7.length : null };
  }), [strips, start, end]);

  const logged = useMemo(() => new Set(strips.flatMap((s) => s.data.map((p) => p.date))), [strips]);

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - r.left;
    if (px < LEFT || px > LEFT + plotW) return setHover(null);
    const i = Math.round(((px - LEFT) / plotW) * (range - 1));
    // snap to the nearest day that has data (within 3 days)
    for (const off of [0, -1, 1, -2, 2, -3, 3]) {
      const d = addDays(start, Math.min(range - 1, Math.max(0, i + off)));
      if (logged.has(d)) return setHover(d);
    }
    setHover(addDays(start, i));
  };

  // weekly grid
  const weeks: string[] = [];
  for (let d = start; d <= end; d = addDays(d, range > 120 ? 14 : 7)) weeks.push(d);

  return (
    <section aria-labelledby="sync-title" className="hud-panel">
      <header className="hud-head flex flex-wrap items-center gap-3 border-b border-line px-4 py-2.5">
        <h2 id="sync-title" className="font-display text-xl font-extrabold text-ink">Sync monitor</h2>
        <span className="text-sm text-ink-2" aria-live="polite">
          {hover ? fmtDate(hover, { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : `Last ${range} days`}
        </span>
        <div className="ml-auto flex gap-1" role="group" aria-label="Range">
          {RANGES.map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              aria-pressed={range === r}
              className={`px-2.5 py-0.5 font-cond text-sm font-semibold transition-colors ${range === r ? "bg-blue text-white" : "text-ink-2 hover:text-ink"}`}
            >
              {r} days
            </button>
          ))}
        </div>
      </header>
      <div ref={wrap} className="px-2 py-3">
        <svg width={w - 16} height={H} onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img"
          aria-label={`Daily ${strips.map((s) => s.label.toLowerCase()).join(", ")} over the last ${range} days`}>
          {/* vertical week grid */}
          {weeks.map((d) => (
            <line key={d} x1={x(d)} x2={x(d)} y1={0} y2={H} stroke={BLUE} strokeOpacity={0.09} />
          ))}
          {prepared.map((s, i) => {
            const top = i * STRIP_H;
            const y = (v: number) => top + 10 + (1 - (v - s.lo) / (s.hi - s.lo)) * (STRIP_H - 22);
            // break the line where days are missing
            let d = "";
            let prev: string | null = null;
            for (const p of s.pts) {
              const cmd = prev && daysBetween(prev, p.date) <= 3 ? "L" : "M"; // bridge short gaps (missed diary days)
              d += `${cmd}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`;
              prev = p.date;
            }
            const hv = hover ? s.byDate.get(hover) : undefined;
            const shown = hover ? hv ?? null : s.pts.length ? s.pts[s.pts.length - 1].value : null;
            return (
              <g key={s.key}>
                <rect x={LEFT} y={top + 4} width={plotW} height={STRIP_H - 8} fill={BLUE} fillOpacity={0.035} />
                <line x1={LEFT} x2={LEFT + plotW} y1={top + STRIP_H / 2} y2={top + STRIP_H / 2} stroke={BLUE} strokeOpacity={0.14} strokeDasharray="2 4" />
                {i > 0 && <line x1={0} x2={w} y1={top} y2={top} stroke="rgba(90,140,255,0.18)" />}
                <text x={0} y={top + 30} fill="#e8eeff" fontSize={15} fontWeight={600} style={{ fontFamily: "var(--font-barlow)" }}>{s.label}</text>
                <text x={0} y={top + 48} fill="#8b9bc0" fontSize={12} style={{ fontFamily: "var(--font-barlow)" }}>
                  {s.domain ? `${s.domain[0]}–${s.domain[1]}` : `${fmtNum(s.lo, 0)}–${fmtNum(s.hi, 0)}`}{s.unit && !s.unit.startsWith("/") ? ` ${s.unit}` : ""}
                </text>
                <path d={d} fill="none" stroke={BLUE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {hover && hv !== undefined && <circle cx={x(hover)} cy={y(hv)} r={4} fill="#ff2d45" stroke="#08101f" strokeWidth={2} />}
                <text x={LEFT + plotW + 16} y={top + 38} fill="#e8eeff" fontSize={30} fontWeight={600} style={{ fontFamily: "var(--font-barlow-cond)" }} className="tabular-nums">
                  {fmtNum(shown)}<tspan fontSize={13} fill="#8b9bc0" dx={3}>{shown === null ? "" : s.unit}</tspan>
                </text>
                <text x={LEFT + plotW + 16} y={top + 56} fill="#8b9bc0" fontSize={12} style={{ fontFamily: "var(--font-barlow)" }}>
                  {hover ? (hv === undefined ? "not logged" : "on this day") : `7-day avg ${fmtNum(s.avg7)}`}
                </text>
              </g>
            );
          })}
          {hover && <line x1={x(hover)} x2={x(hover)} y1={0} y2={H} stroke="#ff2d45" strokeWidth={1} />}
        </svg>
      </div>
    </section>
  );
}
