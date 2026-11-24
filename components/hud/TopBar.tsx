"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, PenLine, Search, X } from "lucide-react";
import { NAV } from "./nav";
import { Mark } from "./Sidebar";

export function TopBar() {
  const path = usePathname();
  const [now, setNow] = useState<Date | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => setOpen(false), [path]);
  const current = NAV.find((n) => (n.href === "/" ? path === "/" : path.startsWith(n.href)));

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-void/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-4 px-4 md:px-8">
        <button className="text-ink-2 md:hidden" onClick={() => setOpen(!open)} aria-label="Menu">
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
        <Link href="/" className="flex items-center gap-2 md:hidden"><Mark size={24} /></Link>

        <div className="flex items-baseline gap-3">
          <span className="font-display text-xl font-extrabold tracking-tight text-ink">AutoCogto</span>
          <span className="hidden font-cond text-[11px] font-semibold uppercase tracking-[0.25em] text-ink-3 sm:inline">
            / <span className="text-blue">{current ? `${current.code} ${current.label}` : "—"}</span>
          </span>
        </div>
        <span className="hud-stripe-blue hidden h-3 flex-1 lg:block" aria-hidden />

        <div className="ml-auto flex items-center gap-3 lg:ml-0">
          <button
            onClick={() => window.dispatchEvent(new Event("open-palette"))}
            className="hidden items-center gap-2 border border-line bg-surface/80 px-3 py-1.5 font-mono text-xs text-ink-3 transition-colors hover:border-blue sm:flex sm:w-56"
          >
            <Search size={14} /> search or jump…
            <kbd className="ml-auto border border-line px-1.5 text-[10px]">Ctrl K</kbd>
          </button>
          <button onClick={() => window.dispatchEvent(new Event("open-palette"))} className="text-ink-2 sm:hidden" aria-label="Search">
            <Search size={18} />
          </button>
          <Link href="/write" className="hud-btn"><PenLine size={14} /> Log</Link>
          <div className="hidden border-l border-line pl-4 text-right lg:block" suppressHydrationWarning>
            <div className="font-cond text-lg font-semibold leading-none tabular-nums text-ink">{now ? now.toLocaleTimeString("en-GB") : "--:--:--"}</div>
            <div className="mt-0.5 font-cond text-[10px] font-semibold uppercase tracking-[0.2em] text-blue">
              {now ? now.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" }) : ""}
            </div>
          </div>
        </div>
      </div>
      {open && (
        <nav className="grid grid-cols-2 gap-1 border-t border-line p-3 md:hidden">
          {NAV.map(({ href, label, icon: Icon, code }) => (
            <Link key={href} href={href} className="flex items-center gap-2 px-3 py-2 font-cond text-sm font-semibold uppercase tracking-wider text-ink-2 hover:bg-blue/10">
              <Icon size={15} /> <span className="text-neon">{code}</span> {label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
