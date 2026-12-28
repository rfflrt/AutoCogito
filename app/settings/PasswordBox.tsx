"use client";

import { useState } from "react";
import { LockButton } from "@/components/hud/Lock";

/** Change the diary password; the diary and its backups are re-encrypted with the new one. */
export function PasswordBox({ min }: { min: number }) {
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ([...next].length < min) return setMsg({ ok: false, text: `At least ${min} characters.` });
    if (next !== again) return setMsg({ ok: false, text: "The two new passwords differ." });
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/auth/password", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ current: cur, next }) });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, text: j.error ?? "Failed." });
    setCur(""); setNext(""); setAgain("");
    setMsg({ ok: true, text: `Changed. ${j.backups} backup${j.backups === 1 ? "" : "s"} re-encrypted${j.skipped ? `, ${j.skipped} left on an older password` : ""}.` });
  };

  const field = "mt-1 w-full border border-line-strong bg-void px-3 py-1.5 text-[13px] text-ink outline-none focus:border-sig";
  return (
    <form onSubmit={submit} className="grid gap-3">
      <label className="sys text-[9px] text-ink-2">Current password<input type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} className={field} /></label>
      <label className="sys text-[9px] text-ink-2">New password<input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className={field} /></label>
      <label className="sys text-[9px] text-ink-2">Again<input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} className={field} /></label>
      {msg && <p role="status" className={`text-[12px] ${msg.ok ? "text-data" : "text-bad"}`}>{msg.text}</p>}
      <div className="flex items-center gap-4">
        <button type="submit" disabled={busy || !cur || !next} className="hud-btn hud-btn-data disabled:opacity-50">{busy ? "Re-encrypting…" : "Change password"}</button>
        <LockButton className="ml-auto" />
      </div>
    </form>
  );
}
