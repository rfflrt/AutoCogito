"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "./nav";

export function Sidebar() {
  const path = usePathname();
  return (
    <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-line bg-surface/60 backdrop-blur md:flex">
      <Link href="/" className="flex items-center gap-3 px-5 py-6">
        <Logo />
        <div>
          <div className="font-display text-[15px] font-bold tracking-[0.2em] text-neon hud-glow">AUTOCOGTO</div>
          <div className="hud-label !text-[9px]">self · telemetry</div>
        </div>
      </Link>
      <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3">
        {NAV.map(({ href, label, icon: Icon, code }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`group relative flex items-center gap-3 rounded-[3px] px-3 py-2 text-[15px] font-medium transition-colors ${
                active ? "bg-neon/10 text-ink" : "text-ink-2 hover:bg-neon/5 hover:text-ink"
              }`}
            >
              {active && <span className="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 bg-neon shadow-[0_0_10px_var(--color-neon)]" />}
              <Icon size={16} className={active ? "text-neon" : "text-ink-3 group-hover:text-neon"} />
              <span className="flex-1">{label}</span>
              <span className="font-mono text-[10px] text-ink-3">{code}</span>
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-line px-5 py-4">
        <div className="hud-label flex items-center gap-2">
          <span className="hud-pulse inline-block h-1.5 w-1.5 rounded-full bg-good" /> local · offline-safe
        </div>
        <div className="mt-1 font-mono text-[10px] text-ink-3">ctrl+k to command</div>
      </div>
    </aside>
  );
}

export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <circle cx="16" cy="16" r="14" fill="none" stroke="var(--color-neon)" strokeWidth="1" opacity="0.5" />
      <circle cx="16" cy="16" r="9" fill="none" stroke="var(--color-neon-2)" strokeWidth="1.5" strokeDasharray="4 3" />
      <circle cx="16" cy="16" r="3" fill="var(--color-neon)" />
      <path d="M16 2v5M16 25v5M2 16h5M25 16h5" stroke="var(--color-neon)" strokeWidth="1" />
    </svg>
  );
}
