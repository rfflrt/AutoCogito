"use client";

import "leaflet/dist/leaflet.css";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Map as LMap, LayerGroup } from "leaflet";

export interface MapPlace { key: string; name: string; lat: number | null; lng: number | null; n: number }

/**
 * Dark Leaflet map. `editKey` makes clicks on the map set that place's coordinates.
 */
export function PlaceMap({ places, editKey, height = 420 }: { places: MapPlace[]; editKey?: string; height?: number }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const router = useRouter();
  const [hint, setHint] = useState(editKey ? "Click the map to set this place's location." : "");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current) return;
      if (!map.current) {
        map.current = L.map(el.current, { zoomControl: true, attributionControl: true }).setView([38.72, -9.14], 3);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          maxZoom: 19, className: "hud-tiles",
        }).addTo(map.current);
        layer.current = L.layerGroup().addTo(map.current);
        if (editKey) {
          map.current.on("click", async (e) => {
            setHint("Saving…");
            await fetch(`/api/places/${encodeURIComponent(editKey)}`, {
              method: "PATCH", headers: { "content-type": "application/json" },
              body: JSON.stringify({ lat: Number(e.latlng.lat.toFixed(6)), lng: Number(e.latlng.lng.toFixed(6)) }),
            });
            setHint("Location saved. Click again to move it.");
            router.refresh();
          });
        }
      }
      const g = layer.current!;
      g.clearLayers();
      const located = places.filter((p) => p.lat !== null && p.lng !== null);
      const maxN = Math.max(1, ...located.map((p) => p.n));
      for (const p of located) {
        const r = 6 + 14 * Math.sqrt(p.n / maxN);
        const m = L.circleMarker([p.lat!, p.lng!], {
          radius: r, color: "#22d3ee", weight: 1.5, fillColor: "#22d3ee", fillOpacity: 0.25,
        }).addTo(g);
        m.bindTooltip(`${p.name} · ${p.n} visit${p.n === 1 ? "" : "s"}`, { direction: "top" });
        if (!editKey) m.on("click", () => router.push(`/places/${encodeURIComponent(p.key)}`));
      }
      if (located.length === 1) map.current.setView([located[0].lat!, located[0].lng!], 14);
      else if (located.length > 1) map.current.fitBounds(L.latLngBounds(located.map((p) => [p.lat!, p.lng!])), { padding: [40, 40], maxZoom: 14 });
    })();
    return () => { cancelled = true; };
  }, [places, editKey, router]);

  useEffect(() => () => { map.current?.remove(); map.current = null; }, []);

  return (
    <div>
      <div ref={el} style={{ height }} className="w-full rounded-[3px]" />
      {hint && <div className="mt-2 font-mono text-[11px] text-ink-3">{hint}</div>}
    </div>
  );
}
