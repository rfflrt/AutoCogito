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
    return [...out, ...nav].slice(0, 30);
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
          className="fixed inset-0 z-[90] flex items-start justify-center bg-void/70 px-4 pt-[12vh] backdrop-blur-sm"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onMouseDown={() => setOpen(false)}
        >
          <motion.div
            className="hud-panel w-full max-w-xl overflow-hidden shadow-[0_0_60px_rgb(34_211_238/0.15)]"
            initial={{ y: -12, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: -8, opacity: 0 }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <span className="font-mono text-neon">&gt;</span>
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => { setQ(e.target.value); setSel(0); }}
                onKeyDown={onKey}
                placeholder="Search people, places, tags, entries or jump to a page"
                className="h-12 w-full bg-transparent font-mono text-sm text-ink outline-none placeholder:text-ink-3"
              />
            </div>
            <div className="max-h-[55vh] overflow-y-auto py-2">
              {results.length === 0 && <div className="px-4 py-6 text-center font-mono text-xs text-ink-3">No signal.</div>}
              {results.map((r, i) => {
                const header = r.group !== lastGroup ? r.group : null;
                lastGroup = r.group;
                const Icon = r.icon;
                return (
                  <div key={`${r.group}-${r.href}-${i}`}>
                    {header && <div className="hud-label px-4 pb-1 pt-3">{header}</div>}
                    <button
                      onMouseEnter={() => setSel(i)}
                      onClick={() => go(r)}
                      className={`flex w-full items-center gap-3 px-4 py-2 text-left ${i === sel ? "bg-neon/10" : ""}`}
                    >
                      <Icon size={15} className={i === sel ? "text-neon" : "text-ink-3"} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] text-ink">{r.label}</span>
                        {r.sub && <span className="block truncate font-mono text-[11px] text-ink-3">{r.sub}</span>}
                      </span>
                      {i === sel && <CornerDownLeft size={13} className="text-ink-3" />}
                    </button>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
