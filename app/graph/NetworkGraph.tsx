"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

const ForceGraph2D = dynamic(() => import("./GraphInner"), { ssr: false });

type Kind = "person" | "place" | "tag";
interface GNode { id: string; name: string; kind: Kind; n: number; key: string; x?: number; y?: number }
/** seen = false when every shared paragraph only cites one side with ~Name */
interface GLink { source: string | GNode; target: string | GNode; n: number; seen: boolean }

const COLOR: Record<Kind, string> = { person: "#c5e09b", place: "#f0c050", tag: "#8a9688" };
const SIG = "#ff6a3d";
const sid = (x: string | GNode) => (typeof x === "string" ? x : x.id);
const label = (n: GNode) => (n.kind === "person" ? "@" : n.kind === "place" ? "!" : "#") + n.name.replace(/\s+/g, "-").toLowerCase();
const hrefOf = (n: GNode) => (n.kind === "person" ? `/people/${encodeURIComponent(n.key)}` : n.kind === "place" ? `/places/${encodeURIComponent(n.key)}` : `/timeline?tag=${encodeURIComponent(n.key)}`);

export function NetworkGraph({ data }: { data: { nodes: GNode[]; links: GLink[] } }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(800);
  const [kinds, setKinds] = useState<Record<Kind, boolean>>({ person: true, place: true, tag: true });
  const [minLinks, setMinLinks] = useState(1);
  const [hover, setHover] = useState<string | null>(null);
  const [font, setFont] = useState({ mono: "monospace", cond: "sans-serif" });

  useEffect(() => {
    const cs = getComputedStyle(document.documentElement);
    setFont({ mono: cs.getPropertyValue("--font-plex-mono").trim() || "monospace", cond: cs.getPropertyValue("--font-barlow-cond").trim() || "sans-serif" });
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // filter by kind and link strength; keep a stable copy so the simulation is not reset on hover
  const graph = useMemo(() => {
    const links = data.links
      .map((l) => ({ source: sid(l.source), target: sid(l.target), n: l.n, seen: l.seen }))
      .filter((l) => l.n >= minLinks && kinds[l.source.split(":")[0] as Kind] && kinds[l.target.split(":")[0] as Kind]);
    const used = new Set(links.flatMap((l) => [l.source, l.target]));
    const nodes = data.nodes.filter((n) => kinds[n.kind] && (used.has(n.id) || minLinks <= 1)).map((n) => ({ ...n }));
    return { nodes, links };
  }, [data, kinds, minLinks]);

  const ranked = useMemo(() => [...graph.nodes].sort((a, b) => b.n - a.n), [graph]);
  const rank = useMemo(() => new Map(ranked.map((n, i) => [n.id, i + 1])), [ranked]);
  const hub = ranked[0]?.id;
  const [selected, setSelected] = useState<string | null>(null);
  const sel = graph.nodes.find((n) => n.id === (selected ?? hub)) ?? null;
  const maxN = Math.max(1, ...graph.nodes.map((n) => n.n));

  const neighbors = useMemo(() => {
    const focus = hover ?? sel?.id;
    const s = new Set<string>();
    if (!focus) return s;
    for (const l of graph.links) {
      const a = sid(l.source), b = sid(l.target);
      if (a === focus) s.add(b);
      if (b === focus) s.add(a);
    }
    s.add(focus);
    return s;
  }, [graph, hover, sel]);

  const selLinks = sel ? graph.links.filter((l) => sid(l.source) === sel.id || sid(l.target) === sel.id) : [];
  const strongest = [...selLinks].sort((a, b) => b.n - a.n)[0];
  const strongestNode = strongest ? graph.nodes.find((n) => n.id === (sid(strongest.source) === sel!.id ? sid(strongest.target) : sid(strongest.source))) : null;
  const radius = (n: GNode) => 6 + 9 * Math.sqrt(n.n / maxN);

  return (
    <>
      <div className="row-fill mb-5 flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        {(["person", "place", "tag"] as Kind[]).map((k) => (
          <button key={k} onClick={() => setKinds({ ...kinds, [k]: !kinds[k] })} aria-pressed={kinds[k]}
            className={`sys flex items-center gap-2 text-[10px] ${kinds[k] ? "text-ink" : "text-ink-3 line-through"}`}>
            {k === "person" ? <span className="inline-block h-2 w-2 rounded-full" style={{ background: COLOR.person }} />
              : k === "place" ? <span className="inline-block h-2 w-2 rotate-45" style={{ background: COLOR.place }} />
              : <span style={{ color: COLOR.tag }}>#</span>}
            {k === "person" ? "People" : k === "place" ? "Places" : "Topics"}
          </button>
        ))}
        <span className="sys flex items-center gap-2 text-[10px] text-ink-2" title="The link only comes from ~Name: one of them was talked about, not there">
          <span className="inline-block w-5 border-t border-dashed" style={{ borderColor: COLOR.person }} />
          Only mentioned
        </span>
        <label className="sys ml-auto flex items-center gap-2 text-[10px] text-sig">
          Min. links
          <select value={minLinks} onChange={(e) => setMinLinks(Number(e.target.value))} className="cursor-pointer appearance-none bg-transparent text-sig outline-none [&>option]:bg-panel">
            {[1, 2, 3, 5, 8].map((v) => <option key={v} value={v}>{v} ▾</option>)}
          </select>
        </label>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_290px]">
        <section className="hud-panel">
          <header className="hud-head"><h2 className="hud-tab">01 / Relational topology</h2>
            <span className="sys ml-auto text-[10px] text-ink-3">{graph.nodes.length} nodes · {graph.links.length} links</span></header>
          <div ref={wrap} className="m-4 overflow-hidden"
            style={{ backgroundImage: "linear-gradient(rgb(197 224 155 / 0.05) 1px, transparent 1px), linear-gradient(90deg, rgb(197 224 155 / 0.05) 1px, transparent 1px)", backgroundSize: "56px 56px" }}>
            <ForceGraph2D
              graphData={graph}
              width={Math.max(300, w)}
              height={620}
              backgroundColor="rgba(0,0,0,0)"
              linkWidth={(l: GLink) => Math.min(3, 0.4 + Math.log2(1 + l.n) * 0.5)}
              linkLineDash={(l: GLink) => (l.seen ? null : [4, 3])}
              linkColor={(l: GLink) => {
                const on = neighbors.size && neighbors.has(sid(l.source)) && neighbors.has(sid(l.target)) && (sid(l.source) === (hover ?? sel?.id) || sid(l.target) === (hover ?? sel?.id));
                return on ? "rgba(197,224,155,0.7)" : "rgba(197,224,155,0.13)";
              }}
              onNodeHover={(n: GNode | null) => setHover(n?.id ?? null)}
              onNodeClick={(n: GNode) => setSelected(n.id)}
              cooldownTicks={140}
              nodeCanvasObject={(node: GNode, ctx: CanvasRenderingContext2D, scale: number) => {
                const r = radius(node);
                const dim = hover !== null && !neighbors.has(node.id);
                const c = node.id === hub ? SIG : COLOR[node.kind];
                ctx.globalAlpha = dim ? 0.25 : 1;
                ctx.beginPath();
                ctx.arc(node.x!, node.y!, r, 0, 2 * Math.PI);
                ctx.fillStyle = "#0a0d0b";
                ctx.fill();
                ctx.lineWidth = (node.id === sel?.id ? 3 : 1.6) / Math.max(1, scale * 0.6);
                ctx.strokeStyle = c;
                ctx.stroke();
                // fixed on-screen text size
                ctx.save();
                ctx.translate(node.x!, node.y!);
                ctx.scale(1 / scale, 1 / scale);
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillStyle = c;
                ctx.font = `700 ${Math.max(10, Math.min(17, r * scale * 0.8))}px ${font.cond}`;
                ctx.fillText(String(rank.get(node.id) ?? "").padStart(2, "0"), 0, 1);
                if (scale > 0.55 || node.n / maxN > 0.2 || node.id === hover) {
                  ctx.font = `400 11px ${font.mono}`;
                  ctx.fillStyle = node.id === hub ? SIG : COLOR[node.kind];
                  ctx.textBaseline = "top";
                  ctx.fillText(label(node), 0, r * scale + 8);
                }
                ctx.restore();
                ctx.globalAlpha = 1;
              }}
              nodePointerAreaPaint={(node: GNode, color: string, ctx: CanvasRenderingContext2D) => {
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.arc(node.x!, node.y!, radius(node) + 3, 0, 2 * Math.PI);
                ctx.fill();
              }}
            />
          </div>
        </section>

        <div className="space-y-5">
          <section className="hud-panel">
            <header className="hud-head"><h2 className="hud-tab">02 / Selected node</h2></header>
            {sel ? (
              <div className="px-4 pb-5 pt-4">
                <h3 className="title-card break-words text-[44px] leading-[1] text-data" style={{ color: sel.id === hub ? SIG : COLOR[sel.kind] }}>{sel.name}</h3>
                <div className="mt-2 text-[11px] text-ink-2">{label(sel)} &nbsp;/&nbsp; {sel.kind === "tag" ? "TOPIC" : sel.kind.toUpperCase()}</div>
                <div className="mt-6 space-y-0.5 text-[12px] text-ink">
                  <div>{sel.n} {sel.kind === "place" ? "visits" : "mentions"}</div>
                  <div>{selLinks.length} connected entities</div>
                </div>
                {strongestNode && (
                  <>
                    <div className="sys mt-6 text-[9px] text-ink-3">Strongest link</div>
                    <div className="mt-1 text-[15px] text-data">{label(strongestNode)} &nbsp;/&nbsp; {strongest!.n}</div>
                  </>
                )}
                <Link href={hrefOf(sel)} className="hud-link mt-6 inline-block">Open {sel.kind === "person" ? "person file" : sel.kind === "place" ? "location file" : "topic"} →</Link>
              </div>
            ) : <p className="p-4 text-[12px] text-ink-3">Click a node.</p>}
          </section>
          <section className="hud-panel">
            <header className="hud-head"><h2 className="hud-tab">03 / Reading the map</h2></header>
            <dl className="space-y-4 px-4 pb-5 pt-4 text-[11px]">
              <div><dt className="sys text-[10px] text-ink">Node size</dt><dd className="text-ink-2">Number of mentions</dd></div>
              <div><dt className="sys text-[10px] text-ink">Link weight</dt><dd className="text-ink-2">Entries where they share a paragraph</dd></div>
              <div><dt className="sys text-[10px] text-ink">Scope</dt><dd className="text-ink-2">Co-occurrence, not causation.</dd></div>
            </dl>
            <div className="sys px-4 pb-4 text-[9px] text-sig">Click to select / drag to pan / scroll to zoom</div>
          </section>
        </div>
      </div>
    </>
  );
}
