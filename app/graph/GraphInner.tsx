"use client";

import ForceGraph2D, { type ForceGraphMethods } from "react-force-graph-2d";
import { useEffect, useRef } from "react";

type SimNode = { x?: number; y?: number; vx?: number; vy?: number };

/** Minimal d3-style force pulling every node gently towards the origin. */
function centerPull(strength: number) {
  let nodes: SimNode[] = [];
  const force = (alpha: number) => {
    for (const n of nodes) {
      n.vx = (n.vx ?? 0) - (n.x ?? 0) * strength * alpha;
      n.vy = (n.vy ?? 0) - (n.y ?? 0) * strength * alpha;
    }
  };
  force.initialize = (ns: SimNode[]) => { nodes = ns; };
  return force;
}

/** Thin wrapper so the parent can load it with ssr:false and still control the simulation via a ref. */
export default function GraphInner(props: Record<string, unknown>) {
  const ref = useRef<ForceGraphMethods | undefined>(undefined);

  useEffect(() => {
    let tries = 0;
    // the ref attaches after the library mounts; wait for it, then spread nodes and fit
    const setup = setInterval(() => {
      const g = ref.current;
      if (!g && ++tries < 50) return;
      clearInterval(setup);
      if (!g) return;
      (g.d3Force("charge") as unknown as { strength: (n: number) => void } | undefined)?.strength(-220);
      (g.d3Force("link") as unknown as { distance: (n: number) => void } | undefined)?.distance(70);
      // keep unconnected nodes (e.g. a place you always visit alone) from drifting off-screen
      (g.d3Force as unknown as (name: string, f: unknown) => void)("pull", centerPull(0.05));
      g.d3ReheatSimulation();
    }, 100);
    const fits = [1200, 2800].map((ms) => setTimeout(() => ref.current?.zoomToFit(600, 70), ms));
    return () => { clearInterval(setup); fits.forEach(clearTimeout); };
  }, []);

  return <ForceGraph2D ref={ref} {...props} />;
}
