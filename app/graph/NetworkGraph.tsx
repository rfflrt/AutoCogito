"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

// Props are typed loosely through the wrapper; callbacks annotate their own params.
const ForceGraph2D = dynamic(() => import("./GraphInner"), { ssr: false });

interface GNode { id: string; name: string; kind: "person" | "place"; n: number; key: string; x?: number; y?: number }
interface GLink { source: string | GNode; target: string | GNode; n: number }

const COLORS = { person: "#f2f2f2", place: "#f2f2f2" };

export function NetworkGraph({ data }: { data: { nodes: GNode[]; links: GLink[] } }) {
  const router = useRouter();
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(800);
  const [hover, setHover] = useState<string | null>(null);
  const maxN = Math.max(1, ...data.nodes.map((n) => n.n));
  // next/font renames families, so resolve the real condensed font name for canvas text
  const [labelFont, setLabelFont] = useState("ui-sans-serif, sans-serif");
  useEffect(() => {
    const fam = getComputedStyle(document.body).getPropertyValue("--font-barlow-cond").trim();
    if (fam) setLabelFont(fam);
  }, []);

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
          return hover && (s === hover || t === hover) ? "rgba(244,241,234,0.85)" : "rgba(255,255,255,0.14)";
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
          ctx.fillStyle = node.kind === "person" ? c : "#000";
          ctx.fill();
          ctx.lineWidth = 1.5 / scale + 0.5;
          ctx.strokeStyle = c;
          ctx.stroke();
          if (scale > 0.9 || node.n / maxN > 0.25 || hover === node.id) {
            // draw at a fixed on-screen size: tiny fonts magnified by the zoom render with broken spacing
            ctx.save();
            ctx.translate(node.x!, node.y! + r + 2 / scale);
            ctx.scale(1 / scale, 1 / scale);
            ctx.font = `600 12px ${labelFont}`;
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            ctx.fillStyle = "#f2f2f2";
            ctx.fillText(node.name.toUpperCase(), 0, 0);
            ctx.restore();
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
