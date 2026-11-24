"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, CornerDownLeft, Hash, MapPin, User } from "lucide-react";
import { NAV } from "./nav";

interface Result { group: string; label: string; sub?: string; href: string; icon: React.ElementType }
interface SearchResp {
  entries: { id: number; date: string; snippet: string }[];
  people: { key: string; name: string }[];
  places: { key: string; name: string }[];
  tags: string[];
}

export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [data, setData] = useState<SearchResp | null>(null);
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
      if (e.key === "Escape") setOpen(false);
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-palette", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-palette", onOpen);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setQ("");
      setSel(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  useEffect(() => {
    if (!q.trim()) { setData(null); return; }
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctl.signal })
        .then((r) => r.json()).then(setData).catch(() => {});
    }, 120);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q]);

  const results: Result[] = useMemo(() => {
    const lq = q.toLowerCase().trim();
    const nav = NAV.filter((n) => !lq || n.label.toLowerCase().includes(lq)).map((n) => ({ group: "Jump", label: n.label, href: n.href, icon: n.icon }));
    const out: Result[] = [];
    if (lq) out.push({ group: "Search", label: `Search entries for “${q}”`, href: `/search?q=${encodeURIComponent(q)}`, icon: BookOpen });
    if (data) {
      out.push(...data.people.map((p) => ({ group: "People", label: p.name, href: `/people/${encodeURIComponent(p.key)}`, icon: User })));
      out.push(...data.places.map((p) => ({ group: "Places", label: p.name, href: `/places/${encodeURIComponent(p.key)}`, icon: MapPin })));
      out.push(...data.tags.map((t) => ({ group: "Tags", label: `#${t}`, href: `/timeline?tag=${encodeURIComponent(t)}`, icon: Hash })));
      out.push(...data.entries.map((e) => ({ group: "Entries", label: e.date, sub: e.snippet.replace(/[⟦⟧]/g, ""), href: `/write?id=${e.id}`, icon: BookOpen })));
    }
    // a page whose name starts with the query is the most likely target: put it first
    const lead = lq ? nav.filter((n) => n.label.toLowerCase().startsWith(lq)) : [];
    return [...lead, ...out, ...nav.filter((n) => !lead.includes(n))].slice(0, 30);
  }, [q, data]);

  const go = useCallback((r?: Result) => {
    if (!r) return;
    setOpen(false);
    router.push(r.href);
  }, [router]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(results.length - 1, s + 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
    if (e.key === "Enter") { e.preventDefault(); go(results[sel]); }
  };

  let lastGroup = "";
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[90] flex items-start justify-center bg-black/75 px-4 pt-[12vh]"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onMouseDown={() => setOpen(false)}
        >
          <motion.div
            className="w-full max-w-[800px] border border-sig bg-panel px-4 shadow-[0_0_60px_-20px_rgba(255,106,61,0.6)]"
            initial={{ y: -10 }} animate={{ y: 0 }} exit={{ y: -6, opacity: 0 }}
            onMouseDown={(e) => e.stopPropagation()}
            role="dialog" aria-label="Command interface"
          >
            <div className="sys flex items-center border-b border-line py-3.5 text-[11px]">
              <span className="text-sig">Command interface / AutoCogito</span>
              <button onClick={() => setOpen(false)} className="ml-auto text-ink-2 hover:text-ink">Esc close</button>
            </div>
            <label className="glass mt-4 flex items-center gap-2 px-4">
              <span className="disp text-[26px] text-white">&gt;</span>
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => { setQ(e.target.value); setSel(0); }}
                onKeyDown={onKey}
                placeholder="Go to…"
                className="disp h-16 w-full bg-transparent text-[26px] text-white outline-none placeholder:text-white/70"
              />
            </label>
            <div className="max-h-[52vh] overflow-y-auto py-2">
              {results.length === 0 && <div className="sys px-4 py-6 text-center text-[11px] text-ink-3">No signal.</div>}
              {results.map((r, i) => {
                const header = r.group !== lastGroup ? r.group : null;
                lastGroup = r.group;
                const code = NAV.find((n) => n.href === r.href && r.group === "Jump")?.code;
                return (
                  <div key={`${r.group}-${r.href}-${i}`}>
                    {header && <div className="sys px-4 pb-2 pt-4 text-[10px] text-sig">{header === "Jump" ? "Navigate" : header}</div>}
                    <button
                      onMouseEnter={() => setSel(i)}
                      onClick={() => go(r)}
                      className={`grid w-full grid-cols-[64px_minmax(0,1fr)_auto] items-center px-4 py-3 text-left ${i === sel ? "bg-data text-[#0b100c]" : "text-ink"}`}
                    >
                      <span className={`sys text-[11px] ${i === sel ? "" : "text-sig"}`}>{code ?? <r.icon size={13} />}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-[17px]">{r.label}</span>
                        {r.sub && <span className={`block truncate text-[11px] ${i === sel ? "text-[#0b100c]/70" : "text-ink-3"}`}>{r.sub}</span>}
                      </span>
                      {(() => {
                        const nk = r.group === "Jump" ? NAV.find((n) => n.href === r.href)?.key : undefined;
                        return nk ? <span className={`sys text-[10px] ${i === sel ? "" : "text-ink-3"}`}>G {nk.toUpperCase()}</span> : i === sel ? <CornerDownLeft size={14} /> : null;
                      })()}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="sys flex flex-wrap gap-x-8 gap-y-1 border-t border-line py-3 text-[9px] text-ink-2">
              <span>↑↓ Navigate</span><span>↵ Open</span><span>Ctrl K Toggle</span>
              <span className="ml-auto normal-case tracking-normal text-ink-3">Everything is one command away.</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
