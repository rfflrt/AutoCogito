import Link from "next/link";
import type { MapPlace } from "./PlaceMap";

/**
 * Tactical-display map: pinned places placed around the most visited one.
 * Bearings are true; distances are compressed (square root) so a far-off day trip
 * does not squeeze the neighbourhood into a dot. No tiles, no network.
 */
export function SchematicMap({ places, height = 520 }: { places: (MapPlace & { rank: number })[]; height?: number }) {
  const W = 680, H = height;
  const pts = places.filter((p) => p.lat !== null && p.lng !== null);
  if (!pts.length) {
    return <div className="flex items-center justify-center text-[12px] text-ink-3" style={{ height }}>No pinned places yet. Open a place to set its location.</div>;
  }
  const hub = [...pts].sort((a, b) => b.n - a.n)[0];
  const k = Math.cos((hub.lat! * Math.PI) / 180);
  // offsets in km from the hub
  const off = new Map(pts.map((p) => [p.key, { x: (p.lng! - hub.lng!) * 111.32 * k, y: (p.lat! - hub.lat!) * 110.57 }]));
  const dist = (o: { x: number; y: number }) => Math.hypot(o.x, o.y);
  const maxD = Math.max(0.05, ...[...off.values()].map(dist));
  const R = Math.min(W, H) * 0.43;
  const pos = new Map([...off].map(([key, o]) => {
    const d = dist(o);
    const r = d === 0 ? 0 : Math.sqrt(d / maxD) * R;
    return [key, { x: W / 2 + (d ? (o.x / d) * r : 0), y: H / 2 - (d ? (o.y / d) * r : 0) }];
  }));
  // nudge pins that would overlap apart (a few relaxation passes), so every pin stays clickable
  const keys = [...pos.keys()];
  const MIN = 30;
  for (let pass = 0; pass < 40; pass++) {
    for (let i = 0; i < keys.length; i++) {
      for (let j = i + 1; j < keys.length; j++) {
        const a = pos.get(keys[i])!, b = pos.get(keys[j])!;
        let dx = b.x - a.x, dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d >= MIN) continue;
        if (d < 0.01) { dx = 1; dy = 0.3; d = Math.hypot(dx, dy); }
        const push = (MIN - d) / 2;
        a.x -= (dx / d) * push; a.y -= (dy / d) * push;
        b.x += (dx / d) * push; b.y += (dy / d) * push;
      }
    }
  }
  const rings = [0.25, 0.5, 1].map((f) => ({ r: Math.sqrt(f) * R, km: f * maxD }));
  const maxN = Math.max(...pts.map((p) => p.n));
  const km = (v: number) => (v < 1 ? `${Math.round(v * 1000)} M` : `${v < 10 ? v.toFixed(1) : Math.round(v)} KM`);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" style={{ aspectRatio: `${W} / ${H}` }} role="img" aria-label="Schematic map of pinned places">
      {Array.from({ length: 11 }, (_, i) => <line key={`v${i}`} x1={(i * W) / 10} x2={(i * W) / 10} y1={0} y2={H} stroke="#c5e09b" strokeOpacity={0.05} />)}
      {Array.from({ length: 10 }, (_, i) => <line key={`h${i}`} x1={0} x2={W} y1={(i * H) / 9} y2={(i * H) / 9} stroke="#c5e09b" strokeOpacity={0.05} />)}
      <line x1={W / 2} x2={W / 2} y1={H / 2 - R - 20} y2={H / 2 + R + 20} stroke="#ff6a3d" strokeOpacity={0.18} />
      <line x1={W / 2 - R - 20} x2={W / 2 + R + 20} y1={H / 2} y2={H / 2} stroke="#ff6a3d" strokeOpacity={0.18} />
      {rings.map((g) => (
        <g key={g.r}>
          <circle cx={W / 2} cy={H / 2} r={g.r} fill="none" stroke="#ff6a3d" strokeOpacity={0.38} strokeDasharray="3 6" />
          <text x={W / 2 + 6} y={H / 2 - g.r - 6} fill="#ff6a3d" fillOpacity={0.6} fontSize={9} style={{ fontFamily: "var(--font-plex-mono)" }}>{km(g.km)}</text>
        </g>
      ))}
      {pts.filter((p) => p !== hub).map((p) => (
        <line key={`l${p.key}`} x1={pos.get(hub.key)!.x} y1={pos.get(hub.key)!.y} x2={pos.get(p.key)!.x} y2={pos.get(p.key)!.y} stroke="#c5e09b" strokeOpacity={0.12} />
      ))}
      <text x={W - 16} y={26} textAnchor="end" fill="#ff6a3d" fontSize={13} style={{ fontFamily: "var(--font-plex-mono)" }}>N ↑</text>
      {pts.map((p) => {
        const { x, y } = pos.get(p.key)!;
        const r = 11 + 5 * Math.sqrt(p.n / maxN);
        const hubX = pos.get(hub.key)!.x;
        // labels point away from the hub so a tight cluster does not stack text on neighbouring pins
        const right = p.key === hub.key ? x < W * 0.78 : x >= hubX ? x < W * 0.78 : x < W * 0.22;
        return (
          <Link key={p.key} href={`/places/${encodeURIComponent(p.key)}`}>
            <g className="cursor-pointer [&:hover_circle]:fill-[#ff8a63]">
              <title>{`${p.name} · ${p.n} visits · ${km(dist(off.get(p.key)!))} from ${hub.name}`}</title>
              <circle cx={x} cy={y} r={r} fill="#ff6a3d" fillOpacity={0.9} />
              <text x={x} y={y + 5} textAnchor="middle" fill="#fff" fontSize={11} style={{ fontFamily: "var(--font-plex-mono)" }}>{String(p.rank).padStart(2, "0")}</text>
              <text x={right ? x + r + 10 : x - r - 10} y={y + 5} textAnchor={right ? "start" : "end"} fill="#c5e09b" fontSize={11} letterSpacing="1"
                style={{ fontFamily: "var(--font-plex-mono)", textTransform: "uppercase" }}>{p.name}</text>
            </g>
          </Link>
        );
      })}
      <text x={16} y={H - 14} fill="#5f6a60" fontSize={9} letterSpacing="1" style={{ fontFamily: "var(--font-plex-mono)" }}>
        SCHEMATIC / CENTRED ON {hub.name.toUpperCase()} / TRUE BEARING, COMPRESSED DISTANCE
      </text>
    </svg>
  );
}
