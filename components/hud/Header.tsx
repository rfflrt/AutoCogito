"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { PenLine, Search } from "lucide-react";
import { NAV } from "./nav";

export function Header() {
  const path = usePathname();
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-void/95 backdrop-blur-sm">
      {/* top row */}
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-4 px-4 md:px-8">
        <Link href="/" className="flex items-center gap-3">
          <Mark />
          <div className="leading-none">
            <div className="font-display text-[22px] font-extrabold tracking-tight text-ink">AutoCogto</div>
            <div className="mt-0.5 font-cond text-[10px] font-semibold uppercase tracking-[0.3em] text-ink-3">personal telemetry</div>
          </div>
        </Link>

        <div className="ml-auto flex items-center gap-3">
          <button
            onClick={() => window.dispatchEvent(new Event("open-palette"))}
            className="hidden items-center gap-2 border border-line bg-surface px-3 py-1.5 font-mono text-xs text-ink-3 transition-colors hover:border-line-strong sm:flex sm:w-56 md:w-72"
          >
            <Search size={14} /> search or jump…
            <kbd className="ml-auto border border-line px-1.5 text-[10px]">Ctrl K</kbd>
          </button>
          <button onClick={() => window.dispatchEvent(new Event("open-palette"))} className="text-ink-2 sm:hidden" aria-label="Search">
            <Search size={18} />
          </button>
          <Link href="/write" className="hud-btn"><PenLine size={14} /> Log</Link>
          <div className="hidden items-center gap-2 xl:flex" title="All data stays on this machine">
            <span className="hud-stripe h-3 w-10 opacity-80" aria-hidden />
            <span className="font-cond text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-3">local</span>
          </div>
          <div className="hidden border-l border-line pl-4 text-right lg:block" suppressHydrationWarning>
            <div className="font-cond text-lg font-semibold leading-none tabular-nums text-ink">{now ? now.toLocaleTimeString("en-GB") : "--:--:--"}</div>
            <div className="mt-0.5 font-cond text-[10px] font-semibold uppercase tracking-[0.2em] text-ink-3">
              {now ? now.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short", year: "numeric" }) : ""}
            </div>
          </div>
        </div>
      </div>

      {/* nav row */}
      <nav className="mx-auto flex max-w-[1400px] items-stretch overflow-x-auto px-4 md:px-8" aria-label="Main">
        {NAV.map(({ href, label, code }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`group relative flex shrink-0 items-baseline gap-1.5 px-2.5 pb-2.5 pt-1.5 font-cond text-[13px] font-semibold uppercase tracking-[0.1em] transition-colors ${
                active ? "text-neon" : "text-ink-2 hover:text-ink"
              }`}
            >
              <span className={`text-[10px] ${active ? "text-neon" : "text-ink-3"}`}>{code}</span>
              {label}
              <span className={`absolute inset-x-2.5 bottom-0 h-[2px] ${active ? "bg-neon" : "bg-transparent group-hover:bg-line"}`} />
            </Link>
          );
        })}
      </nav>
    </header>
  );
}

/** Original mark: hexagon with an inner node. */
export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <polygon points="16,2 28,9 28,23 16,30 4,23 4,9" fill="none" stroke="var(--color-neon)" strokeWidth="2" />
      <polygon points="16,10 21,13 21,19 16,22 11,19 11,13" fill="var(--color-neon)" />
    </svg>
  );
}
