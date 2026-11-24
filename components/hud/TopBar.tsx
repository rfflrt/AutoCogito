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
    <header className="sticky top-0 z-30 border-b border-line bg-black">
      <div className="mx-auto flex h-14 max-w-[1400px] items-stretch gap-4 px-4 md:px-8">
        <button className="text-neon md:hidden" onClick={() => setOpen(!open)} aria-label="Menu">
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
        <Link href="/" className="flex items-center md:hidden"><Mark size={24} color="var(--color-neon)" /></Link>

        <div className="sys flex items-center gap-3 text-[15px]">
          <span className="text-ink">AutoCogto</span>
          <span className="hidden h-4 w-px bg-line sm:block" />
          <span className="hidden text-neon sm:inline">{current?.label ?? ""}</span>
        </div>

        <div className="ml-auto flex items-center gap-3">
          <button
            onClick={() => window.dispatchEvent(new Event("open-palette"))}
            className="hidden items-center gap-2 border border-line px-3 py-1.5 font-mono text-xs text-ink-3 hover:border-neon sm:flex sm:w-56"
          >
            <Search size={14} /> Search or jump
            <kbd className="ml-auto border border-line px-1.5 text-[10px]">Ctrl K</kbd>
          </button>
          <button onClick={() => window.dispatchEvent(new Event("open-palette"))} className="text-neon sm:hidden" aria-label="Search">
            <Search size={18} />
          </button>
          <Link href="/write" className="hud-btn"><PenLine size={14} /> Log</Link>
          <div className="hidden border-l border-line pl-4 text-right lg:block" suppressHydrationWarning>
            <div className="sys text-xl leading-none tabular-nums text-ink">{now ? now.toLocaleTimeString("en-GB") : "--:--:--"}</div>
            <div className="sys mt-0.5 text-[11px] text-neon">
              {now ? now.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" }) : ""}
            </div>
          </div>
        </div>
      </div>
      {open && (
        <nav className="grid grid-cols-2 gap-px border-t border-line bg-line md:hidden">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className="sys flex items-center gap-2 bg-black px-3 py-3 text-sm text-ink-2 hover:text-neon">
              <Icon size={15} /> {label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
