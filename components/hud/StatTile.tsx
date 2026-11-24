import Link from "next/link";
import { fmtNum } from "./viz";

export function Sparkline({ values, width = 120, height = 32, color = "var(--color-neon)" }: { values: number[]; width?: number; height?: number; color?: string }) {
  if (values.length < 2) return <svg width={width} height={height} />;
  const min = Math.min(...values), max = Math.max(...values);
  const pts = values.map((v, i) => [
    (i / (values.length - 1)) * (width - 4) + 2,
    height - 3 - (max === min ? 0.5 : (v - min) / (max - min)) * (height - 6),
  ]);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg width={width} height={height} className="overflow-visible" aria-hidden>
      <path d={`${d}L${lx},${height}L2,${height}Z`} fill={color} opacity={0.08} />
      <path d={d} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 3px ${color})` }} />
      <circle cx={lx} cy={ly} r={2.5} fill={color} />
    </svg>
  );
}

export function StatTile({
  label, value, unit, delta, deltaGood, spark, href, sub,
}: {
  label: string; value: number | string | null; unit?: string; delta?: number | null; deltaGood?: boolean;
  spark?: number[]; href?: string; sub?: string;
}) {
  const body = (
    <div className="hud-panel h-full p-4 transition-colors hover:border-line-strong">
      <div className="hud-label">{label}</div>
      <div className="mt-2 flex items-end justify-between gap-2">
        <div>
          <span className="font-mono text-3xl font-semibold tabular-nums text-ink">{typeof value === "number" ? fmtNum(value) : value ?? "—"}</span>
          {unit && <span className="ml-1 font-mono text-xs text-ink-3">{unit}</span>}
        </div>
        {spark && <Sparkline values={spark} width={90} height={30} />}
      </div>
      <div className="mt-1 h-4 font-mono text-[11px]">
        {delta !== undefined && delta !== null && Math.abs(delta) >= 0.05 ? (
          <span className={deltaGood === undefined ? "text-ink-2" : deltaGood ? "text-good" : "text-bad"}>
            {delta > 0 ? "▲" : "▼"} {fmtNum(Math.abs(delta))} <span className="text-ink-3">vs 7-day avg</span>
          </span>
        ) : (
          <span className="text-ink-3">{sub ?? ""}</span>
        )}
      </div>
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}
