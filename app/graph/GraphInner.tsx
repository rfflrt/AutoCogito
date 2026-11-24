"use client";

import ForceGraph2D, { type ForceGraphMethods } from "react-force-graph-2d";
import { useEffect, useRef } from "react";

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
      g.d3ReheatSimulation();
    }, 100);
    const fits = [1200, 2800].map((ms) => setTimeout(() => ref.current?.zoomToFit(600, 70), ms));
    return () => { clearInterval(setup); fits.forEach(clearTimeout); };
  }, []);

  return <ForceGraph2D ref={ref} {...props} />;
}
