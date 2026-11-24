"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "./nav";

/** Thin icon rail. Labels fly out on hover/focus. */
export function Sidebar() {
  const path = usePathname();
  return (
    <aside className="sticky top-0 z-40 hidden h-screen w-[68px] shrink-0 flex-col border-r border-line bg-surface/90 backdrop-blur md:flex">
      <Link href="/" className="flex h-14 items-center justify-center border-b border-line" aria-label="AutoCogto home">
        <Mark />
      </Link>
      <nav className="flex flex-1 flex-col items-stretch gap-0.5 py-3" aria-label="Main">
        {NAV.map(({ href, label, icon: Icon, code }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              aria-current={active ? "page" : undefined}
              className={`group relative flex h-12 flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? "bg-blue/15 text-neon" : "text-ink-3 hover:bg-blue/10 hover:text-ink"
              }`}
            >
              {active && <span className="absolute inset-y-1 left-0 w-[3px] bg-neon" />}
              <Icon size={18} strokeWidth={active ? 2.2 : 1.6} />
              <span className={`font-cond text-[9px] font-bold tracking-[0.15em] ${active ? "text-neon" : "text-ink-3"}`}>{code}</span>
              {/* flyout label */}
              <span className="pointer-events-none absolute left-full top-1/2 ml-2 -translate-y-1/2 whitespace-nowrap border border-line-strong bg-panel px-3 py-1 font-cond text-xs font-semibold uppercase tracking-[0.16em] text-ink opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <span className="mr-2 text-neon">{code}</span>{label}
              </span>
            </Link>
          );
        })}
      </nav>
      <div className="flex flex-col items-center gap-2 border-t border-line py-3" title="All data stays on this machine">
        <span className="hud-pulse inline-block h-1.5 w-1.5 bg-good" />
        <span className="font-cond text-[9px] font-bold tracking-[0.2em] text-ink-3 [writing-mode:vertical-rl]">LOCAL</span>
      </div>
    </aside>
  );
}

/** Original mark: nested hexagons. */
export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <polygon points="16,2 28,9 28,23 16,30 4,23 4,9" fill="none" stroke="var(--color-blue)" strokeWidth="1.5" />
      <polygon points="16,9 22,12.5 22,19.5 16,23 10,19.5 10,12.5" fill="var(--color-neon)" />
      <path d="M16 2v7M16 23v7" stroke="var(--color-blue)" strokeWidth="1.5" />
    </svg>
  );
}
