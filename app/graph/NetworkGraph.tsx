"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

// Props are typed loosely through the wrapper; callbacks annotate their own params.
const ForceGraph2D = dynamic(() => import("./GraphInner"), { ssr: false });

interface GNode { id: string; name: string; kind: "person" | "place"; n: number; key: string; x?: number; y?: number }
interface GLink { source: string | GNode; target: string | GNode; n: number }

const COLORS = { person: "#0aa2c0", place: "#c650d9" };

export function NetworkGraph({ data }: { data: { nodes: GNode[]; links: GLink[] } }) {
  const router = useRouter();
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(800);
  const [hover, setHover] = useState<string | null>(null);
  const maxN = Math.max(1, ...data.nodes.map((n) => n.n));

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const neighbors = new Set<string>();
  if (hover) {
    for (const l of data.links) {
      const s = typeof l.source === "string" ? l.source : l.source.id;
      const t = typeof l.target === "string" ? l.target : l.target.id;
      if (s === hover) neighbors.add(t);
      if (t === hover) neighbors.add(s);
    }
    neighbors.add(hover);
  }

  return (
    <div ref={wrap} className="w-full">
      <ForceGraph2D
        graphData={data}
        width={w}
        height={620}
        backgroundColor="rgba(0,0,0,0)"
        nodeRelSize={4}
        nodeVal={(n: GNode) => 1 + 12 * (n.n / maxN)}
        linkWidth={(l: GLink) => Math.min(6, 0.5 + Math.log2(1 + l.n))}
        linkColor={(l: GLink) => {
          const s = typeof l.source === "string" ? l.source : l.source.id;
          const t = typeof l.target === "string" ? l.target : l.target.id;
          return hover && (s === hover || t === hover) ? "rgba(34,211,238,0.7)" : "rgba(159,179,200,0.14)";
        }}
        onNodeHover={(n: GNode | null) => setHover(n?.id ?? null)}
        onNodeClick={(n: GNode) => router.push(`/${n.kind === "person" ? "people" : "places"}/${encodeURIComponent(n.key)}`)}
        cooldownTicks={120}
        nodeCanvasObject={(node: GNode, ctx: CanvasRenderingContext2D, scale: number) => {
          const r = 3 + 10 * Math.sqrt(node.n / maxN);
          const dim = hover && !neighbors.has(node.id);
          const c = COLORS[node.kind];
          ctx.globalAlpha = dim ? 0.2 : 1;
          ctx.beginPath();
          ctx.arc(node.x!, node.y!, r, 0, 2 * Math.PI);
          ctx.fillStyle = c + "40";
          ctx.fill();
          ctx.lineWidth = 1.5 / scale + 0.5;
          ctx.strokeStyle = c;
          ctx.shadowColor = c;
          ctx.shadowBlur = 10;
          ctx.stroke();
          ctx.shadowBlur = 0;
          if (scale > 0.9 || node.n / maxN > 0.25 || hover === node.id) {
            const fs = Math.max(10 / scale, 3);
            ctx.font = `${fs}px ui-monospace, monospace`;
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            ctx.fillStyle = "#e6f1ff";
            ctx.fillText(node.name, node.x!, node.y! + r + 2);
          }
          ctx.globalAlpha = 1;
        }}
        nodePointerAreaPaint={(node: GNode, color: string, ctx: CanvasRenderingContext2D) => {
          const r = 6 + 10 * Math.sqrt(node.n / maxN);
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(node.x!, node.y!, r, 0, 2 * Math.PI);
          ctx.fill();
        }}
      />
    </div>
  );
}
