"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "./nav";

/** Thin icon rail. Labels fly out on hover/focus. */
export function Sidebar() {
  const path = usePathname();
  return (
    <aside className="sticky top-0 z-40 hidden h-screen w-16 shrink-0 flex-col border-r-2 border-neon bg-black md:flex">
      <Link href="/" className="flex h-14 items-center justify-center bg-neon" aria-label="AutoCogto home">
        <Mark />
      </Link>
      <nav className="flex flex-1 flex-col py-2" aria-label="Main">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              aria-current={active ? "page" : undefined}
              className={`group relative flex h-12 items-center justify-center ${active ? "bg-neon text-black" : "text-neon/70 hover:text-neon"}`}
            >
              <Icon size={20} strokeWidth={active ? 2.4 : 1.8} />
              <span className="sys pointer-events-none absolute left-full top-1/2 z-50 ml-[2px] -translate-y-1/2 whitespace-nowrap bg-neon px-3 py-1 text-sm text-black opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100">
                {label}
              </span>
            </Link>
          );
        })}
      </nav>
      <div className="flex flex-col items-center gap-2 py-3" title="All data stays on this machine">
        <span className="hud-pulse inline-block h-2 w-2 bg-good" />
        <span className="sys text-[10px] text-ink-3 [writing-mode:vertical-rl]">Local</span>
      </div>
    </aside>
  );
}

/** Original mark: hexagon with a cut core, drawn in black on the orange block. */
export function Mark({ size = 30, color = "#000" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <polygon points="16,2 28,9 28,23 16,30 4,23 4,9" fill="none" stroke={color} strokeWidth="2.5" />
      <polygon points="16,10 21,13 21,19 16,22 11,19 11,13" fill={color} />
    </svg>
  );
}
