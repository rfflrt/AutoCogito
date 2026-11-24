"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Rename a person or place, or merge it into an existing one by typing that one's name.
 * Every past entry that mentions it is rewritten.
 */
export function RenameEntity({ kind, entityKey, name, mentions }: { kind: "person" | "place"; entityKey: string; name: string; mentions: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(name);
  const [others, setOthers] = useState<{ key: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sigil = kind === "person" ? "@" : "!";
  const listId = `rename-${kind}-options`;

  useEffect(() => {
    if (!open) return;
    fetch("/api/suggest").then((r) => r.json()).then((s) => setOthers((kind === "person" ? s.people : s.places).filter((o: { key: string }) => o.key !== entityKey))).catch(() => {});
  }, [open, kind, entityKey]);

  const keyOf = (v: string) => v.trim().replace(/\s+/g, "-").replace(/[-_]+$/, "").normalize("NFC").toLowerCase();
  const target = others.find((o) => o.key === keyOf(value));
  const unchanged = keyOf(value) === entityKey && value.trim() === name;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim() || unchanged) return;
    const what = target
      ? `Merge ${name} into ${target.name}? ${mentions} ${mentions === 1 ? "entry" : "entries"} will be rewritten to ${sigil}${keyOf(value)} and their notes combined. This cannot be undone (a backup snapshot is taken first).`
      : `Rename ${name} to ${value.trim()}? ${mentions} ${mentions === 1 ? "entry" : "entries"} will be rewritten.`;
    if (!confirm(what)) return;
    setBusy(true);
    setError("");
    const res = await fetch("/api/entities", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, key: entityKey, name: value }) });
    const j = await res.json();
    setBusy(false);
    if (!res.ok) return setError(j.error ?? "Failed");
    router.push(`/${kind === "person" ? "people" : "places"}/${encodeURIComponent(j.key)}`);
    router.refresh();
  };

  if (!open) {
    return <button onClick={() => setOpen(true)} className="hud-link mt-5">Rename / merge</button>;
  }
  return (
    <form onSubmit={submit} className="mt-4 w-[300px]">
      <label className="sys mb-1.5 block text-[10px] text-ink-2" htmlFor={`rename-${entityKey}`}>New name, or an existing one to merge into</label>
      <div className="flex gap-2">
        <input id={`rename-${entityKey}`} list={listId} value={value} onChange={(e) => setValue(e.target.value)} autoFocus className="hud-input !py-1.5" />
        <datalist id={listId}>{others.map((o) => <option key={o.key} value={o.name} />)}</datalist>
        <button disabled={busy || unchanged || !value.trim()} className="hud-btn !px-3 !py-1 !text-[14px]">{target ? "Merge" : "Rename"}</button>
      </div>
      <div className="mt-1.5 flex text-[10px]">
        <span className={target ? "text-warn" : "text-ink-3"}>
          {error ? <span className="text-bad">{error}</span> : target ? `Merges into ${target.name}` : `Becomes ${sigil}${keyOf(value) || "…"}`}
        </span>
        <button type="button" onClick={() => { setOpen(false); setValue(name); setError(""); }} className="sys ml-auto text-ink-3 hover:text-ink">Cancel</button>
      </div>
    </form>
  );
}
