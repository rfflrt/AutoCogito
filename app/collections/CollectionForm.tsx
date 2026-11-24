"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Init = { key?: string; name?: string; description?: string; date_from?: string | null; date_to?: string | null };

/** Create a collection, or edit / delete an existing one. */
export function CollectionForm({ initial = {} }: { initial?: Init }) {
  const router = useRouter();
  const editing = !!initial.key;
  const [name, setName] = useState(initial.name ?? "");
  const [description, setDescription] = useState(initial.description ?? "");
  const [from, setFrom] = useState(initial.date_from ?? "");
  const [to, setTo] = useState(initial.date_to ?? "");
  const [msg, setMsg] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setMsg("Give it a name.");
    if (from && to && from > to) return setMsg("The range ends before it starts.");
    const res = await fetch(editing ? `/api/collections/${encodeURIComponent(initial.key!)}` : "/api/collections", {
      method: editing ? "PATCH" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, description, date_from: from || null, date_to: to || null }),
    });
    const j = await res.json();
    if (!res.ok) return setMsg(j.error ?? "Failed");
    if (editing) { setMsg("Saved"); router.refresh(); }
    else router.push(`/collections/${encodeURIComponent(j.key)}`);
  };

  const remove = async () => {
    if (!confirm(`Delete the collection "${initial.name}"? Its entries are kept; only the grouping goes.`)) return;
    await fetch(`/api/collections/${encodeURIComponent(initial.key!)}`, { method: "DELETE" });
    router.push("/collections");
    router.refresh();
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block">
        <span className="sys mb-1.5 block text-[9px] text-ink-2">Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Kyoto trip" className="hud-input" />
      </label>
      <label className="block">
        <span className="sys mb-1.5 block text-[9px] text-ink-2">Description</span>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Optional" className="hud-input resize-y" />
      </label>
      <div>
        <span className="sys mb-1.5 block text-[9px] text-ink-2">Date range (optional): entries inside it join automatically</span>
        <div className="grid grid-cols-2 gap-2">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="hud-input" aria-label="From" />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="hud-input" aria-label="To" />
        </div>
      </div>
      <p className="text-[11px] text-ink-3">You can also add any entry by hand from the Write screen.</p>
      <div className="flex items-center gap-4">
        <button className="hud-btn !py-2 !text-[16px]">{editing ? "Save collection" : "Create collection"}</button>
        {editing && <button type="button" onClick={remove} className="hud-link !text-bad">Delete</button>}
        <span className="sys ml-auto text-[10px] text-ink-2">{msg}</span>
      </div>
    </form>
  );
}
