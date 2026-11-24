"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { NAV } from "./nav";

const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

/**
 * Global keys, ignored while typing:
 *   G then a letter  go to a page (G D dashboard, G W write…)
 *   N                new entry
 *   /                search
 *   ?                show this list
 */
export function Shortcuts() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      const k = e.key.toLowerCase();
      if (pending) {
        setPending(false);
        clearTimeout(timer);
        const hit = NAV.find((n) => n.key === k);
        if (hit) { e.preventDefault(); router.push(hit.href); }
        return;
      }
      if (k === "g") { setPending(true); timer = setTimeout(() => setPending(false), 1200); return; }
      if (k === "n") { e.preventDefault(); router.push("/write"); return; }
      if (k === "/") { e.preventDefault(); router.push("/search"); return; }
      if (e.key === "?") { setHelp((h) => !h); return; }
      if (e.key === "Escape") setHelp(false);
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); clearTimeout(timer); };
  }, [pending, router]);

  return (
    <>
      {pending && (
        <div className="sys glass fixed bottom-5 right-5 z-[80] px-3 py-2 text-[11px] text-white" role="status">G — go to…</div>
      )}
      {help && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/70" onClick={() => setHelp(false)}>
          <div className="w-[420px] border border-sig bg-panel p-5 shadow-[0_0_40px_-12px_rgba(255,106,61,0.7)]" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Keyboard shortcuts">
            <div className="sys mb-4 flex text-[11px] text-sig">Keyboard shortcuts<button onClick={() => setHelp(false)} className="ml-auto text-ink-2 hover:text-ink">Esc close</button></div>
            <dl className="grid grid-cols-[90px_1fr] gap-y-1.5 text-[12px]">
              {NAV.map((n) => (
                <div key={n.href} className="contents"><dt><Kbd>G</Kbd> <Kbd>{n.key === "," ? "," : n.key.toUpperCase()}</Kbd></dt><dd className="text-ink">{n.label}</dd></div>
              ))}
              <dt><Kbd>N</Kbd></dt><dd className="text-ink">New entry</dd>
              <dt><Kbd>/</Kbd></dt><dd className="text-ink">Search</dd>
              <dt><Kbd>Ctrl</Kbd> <Kbd>K</Kbd></dt><dd className="text-ink">Command palette</dd>
              <dt><Kbd>Ctrl</Kbd> <Kbd>S</Kbd></dt><dd className="text-ink">Commit entry (in Write)</dd>
              <dt><Kbd>?</Kbd></dt><dd className="text-ink">This list</dd>
            </dl>
          </div>
        </div>
      )}
    </>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="inline-block min-w-5 border border-line-strong px-1 text-center text-[10px] text-ink-2">{children}</kbd>;
}
