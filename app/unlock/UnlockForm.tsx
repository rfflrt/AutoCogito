"use client";

import { useState } from "react";

export function UnlockForm({ mode, next, min }: { mode: "setup" | "unlock"; next: string; min: number }) {
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const setup = mode === "setup";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (setup && [...pw].length < min) return setErr(`At least ${min} characters.`);
    if (setup && pw !== again) return setErr("The two passwords differ.");
    setBusy(true);
    try {
      const res = await fetch(setup ? "/api/auth/setup" : "/api/auth/unlock", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: pw }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(j.error ?? "Failed.");
        setBusy(false);
        return;
      }
      location.href = next;
    } catch {
      setErr("The server did not answer.");
      setBusy(false);
    }
  };

  const field = "mt-1 w-full border border-line-strong bg-void px-3 py-2 text-[14px] text-ink outline-none focus:border-sig";
  return (
    <form onSubmit={submit} className="mt-6">
      {setup && (
        <p className="mb-5 text-[12px] leading-relaxed text-ink-2">
          Choose a password to encrypt the diary, its search index and every backup. You will need it each time you open
          AutoCogito, here and in the terminal. <span className="text-warn">There is no recovery: forget it and the diary cannot be read.</span>
        </p>
      )}
      <label className="sys block text-[10px] text-ink-2">
        {setup ? "New password" : "Password"}
        <input type="password" autoFocus autoComplete={setup ? "new-password" : "current-password"} value={pw} onChange={(e) => setPw(e.target.value)} className={field} />
      </label>
      {setup && (
        <label className="sys mt-4 block text-[10px] text-ink-2">
          Again
          <input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} className={field} />
        </label>
      )}
      {err && <p role="alert" className="mt-3 text-[12px] text-bad">{err}</p>}
      <button type="submit" disabled={busy || !pw} className="hud-btn hud-btn-data mt-6 w-full disabled:opacity-50">
        {busy ? (setup ? "Encrypting…" : "Unlocking…") : setup ? "Encrypt and open" : "Unlock"}
      </button>
    </form>
  );
}
