"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, PenLine, Search, X } from "lucide-react";
import { NAV } from "./nav";

export function TopBar() {
  const [now, setNow] = useState<Date | null>(null);
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => setOpen(false), [path]);
  const current = NAV.find((n) => (n.href === "/" ? path === "/" : path.startsWith(n.href)));

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-void/70 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-4 px-4 md:px-8">
        <button className="text-ink-2 md:hidden" onClick={() => setOpen(!open)} aria-label="Menu">
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
        <div className="hud-label hidden sm:block">
          sys/<span className="text-neon">{current?.label.toLowerCase().replace(" ", "-") ?? "view"}</span>
        </div>
        <button
          onClick={() => window.dispatchEvent(new Event("open-palette"))}
          className="ml-auto flex w-full max-w-xs items-center gap-2 rounded-[3px] border border-line bg-surface/70 px-3 py-1.5 text-left font-mono text-xs text-ink-3 transition-colors hover:border-line-strong"
        >
          <Search size={14} /> search or jump…
          <kbd className="ml-auto rounded border border-line px-1.5 text-[10px]">Ctrl K</kbd>
        </button>
        <Link href="/write" className="hud-btn hidden sm:inline-flex">
          <PenLine size={14} /> Log
        </Link>
        <div className="hidden text-right font-mono lg:block" suppressHydrationWarning>
          <div className="text-sm text-ink tabular-nums">{now ? now.toLocaleTimeString("en-GB") : "--:--:--"}</div>
          <div className="text-[10px] uppercase tracking-widest text-ink-3">
            {now ? now.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" }) : ""}
          </div>
        </div>
      </div>
      {open && (
        <nav className="grid grid-cols-2 gap-1 border-t border-line p-3 md:hidden">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="flex items-center gap-2 rounded px-3 py-2 text-ink-2 hover:bg-neon/10">
              <Icon size={15} /> {label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
