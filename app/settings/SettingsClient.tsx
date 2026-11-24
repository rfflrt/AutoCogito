"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Pin, Trash2 } from "lucide-react";
import type { MetricDef } from "@/lib/repo";

type Def = MetricDef & { n: number };

const cell = "bg-transparent outline-none focus:bg-panel-2 px-1 py-0.5 -mx-1";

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
    const d: Def = { key, label: key.charAt(0).toUpperCase() + key.slice(1), unit: "", type: "number", min: null, max: null, higher_is_better: 1, pinned: 0, sort: 100, target: null, n: 0 };
    setRows((rs) => [...rs, d]);
    save(d);
  };
  const num = (v: string) => (v === "" ? null : Number(v));

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-[13px]">
          <thead className="sys text-[9px] text-ink-2">
            <tr>
              <th className="py-3 pr-3 font-normal">Token</th><th className="pr-3 font-normal">Label</th><th className="pr-3 font-normal">Type</th>
              <th className="pr-3 font-normal">Range</th><th className="pr-3 font-normal">Unit</th><th className="pr-3 font-normal">Direction</th><th className="pr-3 font-normal" title="at least (higher is better) or at most (lower is better)">Target</th>
              <th className="pr-3 font-normal" title="pinned to dashboard"><Pin size={10} /></th><th className="pr-3 text-right font-normal">Uses</th><th />
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.key} className="border-t border-line">
                <td className="py-3 pr-3 text-tok-metric">{d.key}</td>
                <td className="pr-3"><input className={`${cell} w-28 text-ink`} value={d.label} onChange={(e) => update(d.key, { label: e.target.value })} onBlur={() => save(d)} aria-label={`${d.key} label`} /></td>
                <td className="pr-3">
                  <select className={`${cell} cursor-pointer text-ink [&>option]:bg-panel`} value={d.type} onChange={(e) => update(d.key, { type: e.target.value as Def["type"] }, true)} aria-label={`${d.key} type`}>
                    <option value="number">Number</option><option value="rating">Rating</option><option value="text">Text</option>
                  </select>
                </td>
                <td className="whitespace-nowrap pr-3 text-ink">
                  <input className={`${cell} w-10 text-right`} value={d.min ?? ""} placeholder="–" onChange={(e) => update(d.key, { min: num(e.target.value) })} onBlur={() => save(d)} aria-label={`${d.key} min`} />
                  <span className="text-ink-3">–</span>
                  <input className={`${cell} w-10`} value={d.max ?? ""} placeholder="–" onChange={(e) => update(d.key, { max: num(e.target.value) })} onBlur={() => save(d)} aria-label={`${d.key} max`} />
                </td>
                <td className="pr-3"><input className={`${cell} w-14 text-ink`} value={d.unit} placeholder="—" onChange={(e) => update(d.key, { unit: e.target.value })} onBlur={() => save(d)} aria-label={`${d.key} unit`} /></td>
                <td className="pr-3">
                  <button onClick={() => update(d.key, { higher_is_better: d.higher_is_better ? 0 : 1 }, true)} className="sys text-[10px] text-ink-2 hover:text-ink">
                    {d.higher_is_better ? "Higher ↑" : "Lower ↓"}
                  </button>
                </td>
                <td className="whitespace-nowrap pr-3 text-ink">
                  <span className="text-ink-3">{d.higher_is_better ? "≥" : "≤"}</span>
                  <input className={`${cell} w-12`} value={d.target ?? ""} placeholder="–" onChange={(e) => update(d.key, { target: num(e.target.value) })} onBlur={() => save(d)} aria-label={`${d.key} target`} disabled={d.type === "text"} />
                </td>
                <td className="pr-3">
                  <input type="checkbox" checked={!!d.pinned} onChange={(e) => update(d.key, { pinned: e.target.checked ? 1 : 0 }, true)} aria-label={`Pin ${d.key}`} />
                </td>
                <td className="pr-3 text-right tabular-nums text-ink-3">{d.n}</td>
                <td className="w-6">
                  {d.n === 0 && <button onClick={() => remove(d.key)} className="text-ink-3 hover:text-bad" aria-label={`Delete ${d.key}`}><Trash2 size={13} /></button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex items-center gap-6 border-t border-line pt-4">
        <button onClick={add} className="hud-link">+ Add metric</button>
        <span className="sys ml-auto text-[9px] text-ink-3">{msg || "Changes apply to future parsing"}</span>
      </div>
    </div>
  );
}

export function ImportBox() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [msg, setMsg] = useState("");
  const onFile = async (f: File) => {
    if (mode === "replace" && !confirm("Replace ALL current data with this file? A snapshot of your current diary is saved first, in the backups folder.")) return;
    setMsg("Importing…");
    const res = await fetch(`/api/import?mode=${mode}`, { method: "POST", headers: { "content-type": "application/json" }, body: await f.text() });
    const j = await res.json();
    setMsg(res.ok ? `Done. ${j.totals.entries} entries in total.` : `Error: ${j.error}`);
    router.refresh();
  };
  return (
    <div>
      <h3 className="disp text-[26px] text-ink">Bring your archive.</h3>
      <p className="mt-2 text-[12px] leading-relaxed text-ink-2">
        AutoCogito JSON export.<br />Merge skips entries that already exist.<br />Replace wipes everything first.
      </p>
      <div className="sys mt-4 flex gap-5 text-[10px]">
        <label className="flex cursor-pointer items-center gap-1.5 text-ink"><input type="radio" checked={mode === "merge"} onChange={() => setMode("merge")} /> Merge</label>
        <label className="flex cursor-pointer items-center gap-1.5 text-bad"><input type="radio" checked={mode === "replace"} onChange={() => setMode("replace")} /> Replace all</label>
      </div>
      <input ref={input} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      <button onClick={() => input.current?.click()} className="hud-btn mt-4 w-full !justify-start !text-[12px] !font-normal [font-family:var(--font-mono)]">
        SELECT IMPORT SOURCE →
      </button>
      {msg && <div className="mt-2 text-[11px] text-ink-2">{msg}</div>}
    </div>
  );
}
