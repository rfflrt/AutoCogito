"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Links between the three SCHISM cores, in real pixels.
 * Geometry mirrors the layout in Magi.tsx: container height H, top core at 25%..75% wide and TOP_H tall,
 * lower cores 40% wide and LOW_H tall at the bottom, corners cut by C px.
 * The top core runs from each of its lower cuts to the middle of the top edge of the core below it;
 * the two lower cores are bridged side to side.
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

  const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const lowTop = H - LOW_H;
  const topL = mid([0.25 * W, TOP_H - C], [0.25 * W + C, TOP_H]);
  const topR = mid([0.75 * W, TOP_H - C], [0.75 * W - C, TOP_H]);
  const lowL: [number, number] = [0.2 * W, lowTop];
  const lowR: [number, number] = [0.8 * W, lowTop];
  const bridgeY = lowTop + LOW_H * 0.55;
  const links: [[number, number], [number, number]][] = [[topL, lowL], [topR, lowR], [[0.4 * W, bridgeY], [0.6 * W, bridgeY]]];

  return (
    <svg ref={ref} className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block" aria-hidden>
      {W > 0 && links.map(([a, b], i) => (
        <g key={i}>
          <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={6} strokeOpacity={0.14} />
          <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={1.5} strokeOpacity={0.85} />
        </g>
      ))}
    </svg>
  );
}
