"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Links between the three MAGI cores, drawn from chamfer to chamfer in real pixels.
 * Geometry mirrors the layout in Magi.tsx: container height H, top core at 25%..75% wide and TOP_H tall,
 * lower cores 40% wide and LOW_H tall at the bottom, corners cut by C px.
 */
export function MagiLinks({ H, TOP_H, LOW_H, C, color = "#ff6a3d" }: { H: number; TOP_H: number; LOW_H: number; C: number; color?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [W, setW] = useState(0);
  useEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // point at fraction t along a chamfer edge
  const along = (a: [number, number], b: [number, number], t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const lowTop = H - LOW_H;
  // top core: bottom-left and bottom-right cuts
  const topL = along([0.25 * W, TOP_H - C], [0.25 * W + C, TOP_H], 0.5);
  const topR = along([0.75 * W, TOP_H - C], [0.75 * W - C, TOP_H], 0.5);
  // lower cores: the inner top cut carries two links, one up and one across
  const leftCutA: [number, number] = [0.4 * W - C, lowTop], leftCutB: [number, number] = [0.4 * W, lowTop + C];
  const rightCutA: [number, number] = [0.6 * W + C, lowTop], rightCutB: [number, number] = [0.6 * W, lowTop + C];
  const lUp = along(leftCutA, leftCutB, 0.28), lSide = along(leftCutA, leftCutB, 0.72);
  const rUp = along(rightCutA, rightCutB, 0.28), rSide = along(rightCutA, rightCutB, 0.72);
  const links: [[number, number], [number, number]][] = [[topL, lUp], [topR, rUp], [lSide, rSide]];

  return (
    <svg ref={ref} className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block" width={W} height={H} aria-hidden>
      {W > 0 && links.map(([a, b], i) => (
        <g key={i}>
          <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={6} strokeOpacity={0.14} />
          <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={1.5} strokeOpacity={0.9} />
          {[a, b].map((p, j) => <rect key={j} x={p[0] - 3} y={p[1] - 3} width={6} height={6} fill={color} style={{ filter: `drop-shadow(0 0 4px ${color})` }} />)}
        </g>
      ))}
    </svg>
  );
}
