"use client";

import { useEffect, useState } from "react";
import { Lock } from "lucide-react";

/** End this session; the diary closes and drops the password when no other session is open. */
export function LockButton({ className = "" }: { className?: string }) {
  const lock = async () => {
    await fetch("/api/auth/lock", { method: "POST" }).catch(() => {});
    location.href = "/unlock";
  };
  return (
    <button type="button" onClick={lock} className={`sys flex items-center gap-1.5 text-[11px] text-ink hover:text-sig ${className}`} title="Lock the diary">
      <Lock size={12} /> Lock
    </button>
  );
}

/**
 * When a session runs out while a page is open, API calls start failing with 401.
 * Instead of navigating away (and losing what is being typed), show a strip with a link
 * that unlocks in a new tab; the cookie is shared, so saving again here then works.
 */
export function LockWatch() {
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    const orig = window.fetch;
    window.fetch = async (...args) => {
      const res = await orig(...args);
      if (res.status === 401 && res.headers.get("content-type")?.includes("json")) {
        const url = typeof args[0] === "string" ? args[0] : args[0] instanceof URL ? args[0].href : args[0].url;
        if (!url.includes("/api/auth")) setLocked(true);
      } else if (res.ok) setLocked(false);
      return res;
    };
    return () => {
      window.fetch = orig;
    };
  }, []);
  if (!locked) return null;
  return (
    <div role="alert" className="sys fixed inset-x-0 bottom-0 z-50 flex flex-wrap items-center gap-4 border-t border-bad bg-[#1d0c0c]/95 px-5 py-3 text-[11px] text-ink">
      <span className="text-bad">Diary locked</span>
      <span className="text-ink-2">Your session ended. Nothing on this page was lost: unlock, then save again.</span>
      <a href={`/unlock?next=${encodeURIComponent("/unlock/done")}`} target="_blank" rel="noopener" className="hud-link ml-auto">Unlock in a new tab →</a>
    </div>
  );
}
