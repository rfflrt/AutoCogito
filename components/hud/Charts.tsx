"use client";

import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart,
  Tooltip, XAxis, YAxis, ZAxis,
} from "recharts";
import { AXIS, GRID, VIZ, fmtNum } from "./viz";

const axisProps = {
  stroke: AXIS,
  tick: { fill: AXIS, fontSize: 10, fontFamily: "var(--font-mono)" },
  tickLine: false,
  axisLine: { stroke: GRID },
};

function Tip({ active, payload, label, unit, labelFmt }: {
  active?: boolean; payload?: { name: string; value: number; color: string; dataKey: string }[]; label?: string;
  unit?: string; labelFmt?: (l: string) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-none border border-line-strong bg-panel/95 px-3 py-2 font-mono text-xs">
      <div className="mb-1 text-ink-3">{labelFmt ? labelFmt(String(label)) : label}</div>
      {payload.filter((p) => p.value !== null && p.value !== undefined).map((p) => (
        <div key={p.dataKey} className="flex items-center gap-2 text-ink">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-ink-2">{p.name}</span>
          <span className="ml-auto tabular-nums">{fmtNum(p.value)}{unit ? ` ${unit}` : ""}</span>
        </div>
      ))}
    </div>
  );
}

function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <div className="mb-2 flex flex-wrap gap-4 font-mono text-[11px] text-ink-2">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <svg width="16" height="6"><line x1="0" y1="3" x2="16" y2="3" stroke={i.color} strokeWidth="2" strokeDasharray={i.dashed ? "3 2" : undefined} /></svg>
          {i.label}
        </span>
      ))}
    </div>
  );
}

const shortDate = (d: string) => {
  const [, m, day] = d.split("-");
  return `${day}/${m}`;
};

/** Daily values (thin) + 7-day rolling average (bold). */
export function TimeSeries({
  data, unit, color = VIZ[0], height = 220, domain, name = "Daily", target = null,
}: { data: { date: string; value: number }[]; unit?: string; color?: string; height?: number; domain?: [number | "auto", number | "auto"]; name?: string; target?: number | null }) {
  const rows = data.map((d, i) => {
    const win = data.slice(Math.max(0, i - 6), i + 1);
    return { ...d, avg: win.reduce((a, b) => a + b.value, 0) / win.length };
  });
  return (
    <div>
      <Legend items={[{ label: name, color: `${color}99` }, { label: "7-day avg", color }]} />
      <ResponsiveContainer width="100%" height={height}>
        <ComposedChart data={rows} margin={{ top: 6, right: 8, bottom: 0, left: -12 }}>
          <defs>
            <linearGradient id={`g-${color.slice(1)}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.25} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={28} {...axisProps} />
          <YAxis domain={domain ?? ["auto", "auto"]} width={44} {...axisProps} tickFormatter={(v) => fmtNum(v, 0)} />
          <Tooltip content={<Tip unit={unit} />} cursor={{ stroke: "var(--color-ink-3)", strokeDasharray: "3 3" }} />
          {target !== null && (
            <ReferenceLine y={target} stroke="#ff6a3d" strokeDasharray="4 4" ifOverflow="extendDomain"
              label={{ value: `TARGET ${fmtNum(target)}`, position: "insideTopRight", fill: "#ff6a3d", fontSize: 10, fontFamily: "var(--font-mono)" }} />
          )}
          <Area type="monotone" dataKey="value" name={name} stroke={`${color}99`} strokeWidth={1} fill={`url(#g-${color.slice(1)})`}
            dot={false} activeDot={{ r: 4, stroke: "#0e1310", strokeWidth: 2 }} isAnimationActive={false} />
          <Line type="monotone" dataKey="avg" name="7-day avg" stroke={color} strokeWidth={2} dot={false}
            activeDot={{ r: 4, stroke: "#0e1310", strokeWidth: 2 }} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FORMATS = {
  month: (l: string) => { const [y, m] = l.split("-"); return `${MONTHS[Number(m) - 1]} ${y.slice(2)}`; },
};

export function Bars({
  data, unit, color = VIZ[0], height = 180, name = "Value", labelFormat,
}: { data: { label: string; value: number }[]; unit?: string; color?: string; height?: number; name?: string; labelFormat?: keyof typeof FORMATS }) {
  const labelFmt = labelFormat ? FORMATS[labelFormat] : undefined;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: -12 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="label" {...axisProps} tickFormatter={labelFmt} minTickGap={8} />
        <YAxis width={44} {...axisProps} allowDecimals={false} tickFormatter={(v) => fmtNum(v, 0)} />
        <Tooltip content={<Tip unit={unit} labelFmt={labelFmt} />} cursor={{ fill: "rgba(255,255,255,0.08)" }} />
        <Bar dataKey="value" name={name} fill={color} radius={[0, 0, 0, 0]} maxBarSize={28} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Scatterplot({
  points, xLabel, yLabel, height = 260,
}: { points: { date: string; x: number; y: number }[]; xLabel: string; yLabel: string; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ScatterChart margin={{ top: 6, right: 12, bottom: 16, left: -6 }}>
        <CartesianGrid stroke={GRID} />
        <XAxis type="number" dataKey="x" name={xLabel} domain={["auto", "auto"]} {...axisProps}
          label={{ value: xLabel, position: "insideBottom", offset: -8, fill: AXIS, fontSize: 10, fontFamily: "var(--font-mono)" }} />
        <YAxis type="number" dataKey="y" name={yLabel} domain={["auto", "auto"]} width={44} {...axisProps}
          label={{ value: yLabel, angle: -90, position: "insideLeft", offset: 16, fill: AXIS, fontSize: 10, fontFamily: "var(--font-mono)" }} />
        <ZAxis range={[60, 60]} />
        <Tooltip
          cursor={{ strokeDasharray: "3 3", stroke: AXIS }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0].payload as { date: string; x: number; y: number };
            return (
              <div className="rounded-none border border-line-strong bg-panel/95 px-3 py-2 font-mono text-xs">
                <div className="text-ink-3">{p.date}</div>
                <div className="text-ink">{xLabel}: {fmtNum(p.x)}</div>
                <div className="text-ink">{yLabel}: {fmtNum(p.y)}</div>
              </div>
            );
          }}
        />
        <Scatter data={points} fill={VIZ[0]} fillOpacity={0.7} stroke="#0e1310" strokeWidth={1} isAnimationActive={false} />
      </ScatterChart>
    </ResponsiveContainer>
  );
}

/** Small area for mood/month etc. */
export function MiniArea({ data, color = VIZ[0], height = 120, unit }: { data: { label: string; value: number }[]; color?: string; height?: number; unit?: string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: -18 }}>
        <CartesianGrid stroke={GRID} vertical={false} />
        <XAxis dataKey="label" {...axisProps} />
        <YAxis width={40} {...axisProps} domain={["dataMin - 0.5", "dataMax + 0.5"]} allowDecimals={false} tickFormatter={(v) => fmtNum(v, 0)} />
        <Tooltip content={<Tip unit={unit} />} cursor={{ stroke: AXIS, strokeDasharray: "3 3" }} />
        <Area type="monotone" dataKey="value" name="Avg" stroke={color} strokeWidth={2} fill={color} fillOpacity={0.12}
          dot={{ r: 3, fill: color, stroke: "#0e1310", strokeWidth: 2 }} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
