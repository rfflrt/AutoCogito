"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pin, Plus, Trash2 } from "lucide-react";
import type { MetricDef } from "@/lib/repo";

type Def = MetricDef & { n: number };

export function MetricEditor({ defs }: { defs: Def[] }) {
  const router = useRouter();
  const [rows, setRows] = useState<Def[]>(defs);
  const [msg, setMsg] = useState("");

  const save = async (d: Def) => {
    const res = await fetch("/api/metrics", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(d) });
    setMsg(res.ok ? `Saved ${d.key}` : (await res.json()).error);
    router.refresh();
  };
  const update = (key: string, patch: Partial<Def>, commit = false) => {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    if (commit) save({ ...rows.find((r) => r.key === key)!, ...patch });
  };
  const remove = async (key: string) => {
    await fetch(`/api/metrics?key=${encodeURIComponent(key)}`, { method: "DELETE" });
    setRows((rs) => rs.filter((r) => r.key !== key));
    router.refresh();
  };
  const add = () => {
    const key = prompt("Metric key (lowercase, e.g. coffee):")?.trim().toLowerCase();
    if (!key) return;
    if (!/^[a-z][a-z0-9_]*$/.test(key)) { setMsg("Key must be lowercase letters, digits or _"); return; }
    if (rows.some((r) => r.key === key)) { setMsg("Already exists"); return; }
    const d: Def = { key, label: key.charAt(0).toUpperCase() + key.slice(1), unit: "", type: "number", min: null, max: null, higher_is_better: 1, pinned: 0, sort: 100, n: 0 };
    setRows((rs) => [...rs, d]);
    save(d);
  };

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full text-left font-mono text-xs">
          <thead className="hud-label">
            <tr>
              <th className="py-2 pr-2">key</th><th className="pr-2">label</th><th className="pr-2">unit</th><th className="pr-2">type</th>
              <th className="pr-2">min</th><th className="pr-2">max</th><th className="pr-2" title="higher is better">↑good</th>
              <th className="pr-2" title="pinned to dashboard"><Pin size={11} /></th><th className="pr-2">uses</th><th />
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.key} className="border-t border-line">
                <td className="py-1.5 pr-2 text-tok-metric">{d.key}</td>
                <td className="pr-2"><input className="hud-input !py-0.5 !text-xs" value={d.label} onChange={(e) => update(d.key, { label: e.target.value })} onBlur={() => save(d)} /></td>
                <td className="pr-2"><input className="hud-input !w-14 !py-0.5 !text-xs" value={d.unit} onChange={(e) => update(d.key, { unit: e.target.value })} onBlur={() => save(d)} /></td>
                <td className="pr-2">
                  <select className="hud-input !w-auto !py-0.5 !text-xs" value={d.type} onChange={(e) => update(d.key, { type: e.target.value as Def["type"] }, true)}>
                    <option value="number">number</option><option value="rating">rating</option><option value="text">text</option>
                  </select>
                </td>
                <td className="pr-2"><input className="hud-input !w-14 !py-0.5 !text-xs" value={d.min ?? ""} onChange={(e) => update(d.key, { min: e.target.value === "" ? null : Number(e.target.value) })} onBlur={() => save(d)} /></td>
                <td className="pr-2"><input className="hud-input !w-14 !py-0.5 !text-xs" value={d.max ?? ""} onChange={(e) => update(d.key, { max: e.target.value === "" ? null : Number(e.target.value) })} onBlur={() => save(d)} /></td>
                <td className="pr-2"><input type="checkbox" checked={!!d.higher_is_better} onChange={(e) => update(d.key, { higher_is_better: e.target.checked ? 1 : 0 }, true)} aria-label="higher is better" /></td>
                <td className="pr-2"><input type="checkbox" checked={!!d.pinned} onChange={(e) => update(d.key, { pinned: e.target.checked ? 1 : 0 }, true)} aria-label="pinned" /></td>
                <td className="pr-2 text-ink-3">{d.n}</td>
                <td>
                  {d.n === 0 && (
                    <button onClick={() => remove(d.key)} className="text-ink-3 hover:text-bad" aria-label={`Delete ${d.key}`}><Trash2 size={13} /></button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button onClick={add} className="hud-btn"><Plus size={13} /> Add metric</button>
        <span className="font-mono text-[11px] text-ink-3">{msg}</span>
      </div>
    </div>
  );
}

export function ImportBox() {
  const router = useRouter();
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [msg, setMsg] = useState("");
  const onFile = async (f: File) => {
    if (mode === "replace" && !confirm("Replace ALL current data with this file? This cannot be undone. Make a backup first.")) return;
    setMsg("Importing…");
    const res = await fetch(`/api/import?mode=${mode}`, { method: "POST", headers: { "content-type": "application/json" }, body: await f.text() });
    const j = await res.json();
    setMsg(res.ok ? `Done. ${j.totals.entries} entries in total.` : `Error: ${j.error}`);
    router.refresh();
  };
  return (
    <div className="space-y-3 text-sm">
      <p className="text-ink-2">Import an AutoCogto JSON export. Merge skips entries that already exist (same date and text).</p>
      <div className="flex gap-3 font-mono text-xs">
        <label className="flex items-center gap-1.5"><input type="radio" checked={mode === "merge"} onChange={() => setMode("merge")} /> merge</label>
        <label className="flex items-center gap-1.5 text-bad"><input type="radio" checked={mode === "replace"} onChange={() => setMode("replace")} /> replace all</label>
      </div>
      <input type="file" accept="application/json,.json" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
        className="block w-full font-mono text-xs text-ink-2 file:mr-3 file:rounded file:border file:border-line-strong file:bg-neon/10 file:px-3 file:py-1 file:font-mono file:text-xs file:text-neon" />
      {msg && <div className="font-mono text-xs text-ink-2">{msg}</div>}
    </div>
  );
}
