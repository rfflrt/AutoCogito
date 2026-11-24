"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, daysBetween, fmtDate, MONTHS, parseYmd } from "@/lib/dates";
import { AMBER, DATA, SIG, fmtNum } from "./viz";

export interface Strip {
  key: string;
  label: string;
  unit: string;
  domain: [number, number] | null;
  data: { date: string; value: number }[];
}

const RANGES = [30, 90, 180];
const STRIP_H = 49;
const LEFT = 90;
const RIGHT = 84;
const COLOR: Record<string, string> = { mood: DATA, energy: AMBER, sleep: DATA, stress: SIG };

/** Stacked waveforms sharing one time axis and one crosshair, like pilot sync-ratio traces. */
export function SyncMonitor({ strips, end, n = 2 }: { strips: Strip[]; end: string; n?: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(760);
  const [range, setRange] = useState(180);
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
    for (const off of [0, -1, 1, -2, 2, -3, 3]) {
      const d = addDays(start, Math.min(range - 1, Math.max(0, i + off)));
      if (logged.has(d)) return setHover(d);
    }
    setHover(addDays(start, i));
  };

  // month ticks
  const months: string[] = [];
  {
    const s = parseYmd(start);
    let d = new Date(s.getFullYear(), s.getMonth() + (s.getDate() === 1 ? 0 : 1), 1);
    const e = parseYmd(end);
    while (d <= e) {
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`);
      d = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    }
  }
  const span = `${MONTHS[parseYmd(start).getMonth()]} — ${MONTHS[parseYmd(end).getMonth()]} ${parseYmd(end).getFullYear()}`.toUpperCase();

  return (
    <section aria-labelledby="sync-title" className="hud-panel">
      <header className="hud-head flex-wrap">
        <h2 id="sync-title" className="hud-tab">{String(n).padStart(2, "0")} / Sync monitor</h2>
        <span className="sys ml-auto text-[10px] text-ink-3" aria-live="polite">
          {hover ? fmtDate(hover, { weekday: "short", day: "numeric", month: "short", year: "numeric" }).toUpperCase() : span}
        </span>
        <div className="flex items-center gap-1" role="group" aria-label="Range">
          {RANGES.map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              aria-pressed={range === r}
              className={`sys px-2 py-0.5 text-[10px] ${range === r ? "glass text-white" : "text-ink-3 hover:text-ink"}`}
            >
              {r === 180 ? "6 months" : `${r} days`}
            </button>
          ))}
        </div>
      </header>
      <div ref={wrap} className="px-4 pb-3 pt-4">
        <svg width={w} height={H + 22} onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img" className="block"
          aria-label={`Daily ${strips.map((s) => s.label.toLowerCase()).join(", ")} over the last ${range} days`}>
          {prepared.map((s, i) => {
            const top = i * STRIP_H;
            const c = COLOR[s.key] ?? DATA;
            const y = (v: number) => top + 6 + (1 - (v - s.lo) / (s.hi - s.lo)) * (STRIP_H - 16);
            let d = "";
            let prev: string | null = null;
            for (const p of s.pts) {
              const cmd = prev && daysBetween(prev, p.date) <= 3 ? "L" : "M";
              d += `${cmd}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`;
              prev = p.date;
            }
            const hv = hover ? s.byDate.get(hover) : undefined;
            const shown = hover ? hv ?? null : s.avg7;
            const unit = s.unit === "h" ? "h" : "";
            return (
              <g key={s.key}>
                <line x1={LEFT} x2={LEFT + plotW} y1={top + STRIP_H / 2} y2={top + STRIP_H / 2} stroke={c} strokeOpacity={0.12} />
                <text x={0} y={top + STRIP_H / 2 + 4} fill={s.key === "stress" ? SIG : s.key === "energy" ? AMBER : "#e8ecdf"} fontSize={10}
                  letterSpacing="0.8" style={{ fontFamily: "var(--font-plex-mono)", textTransform: "uppercase" }}>{s.label}</text>
                <path d={d} fill="none" stroke={c} strokeWidth={1.25} strokeLinejoin="round" />
                {hover && hv !== undefined && <rect x={x(hover) - 3} y={y(hv) - 3} width={6} height={6} fill={c} />}
                <text x={LEFT + plotW + 20} y={top + STRIP_H / 2 + 8} fill={c} fontSize={22} fontWeight={700}
                  style={{ fontFamily: "var(--font-barlow-cond)" }}>
                  {fmtNum(shown)}{shown === null ? "" : unit}
                </text>
              </g>
            );
          })}
          {months.map((m) => (
            <text key={m} x={x(m)} y={H + 16} fill="#5f6a60" fontSize={10} textAnchor="middle" style={{ fontFamily: "var(--font-plex-mono)" }}>
              {MONTHS[parseYmd(m).getMonth()].toUpperCase()}
            </text>
          ))}
          {hover && <line x1={x(hover)} x2={x(hover)} y1={0} y2={H} stroke="#e8ecdf" strokeOpacity={0.6} strokeDasharray="2 3" />}
        </svg>
        <div className="sys mt-1 text-right text-[9px] text-ink-3">{hover ? "Values on this day" : "Right column: 7-day average"}</div>
      </div>
    </section>
  );
}
