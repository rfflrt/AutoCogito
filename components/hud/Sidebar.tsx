"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "./nav";

/** Numbered command list with the system mark on top and subject readout below. */
export function Sidebar({ records, since }: { records: number; since: string | null }) {
  const path = usePathname();
  return (
    <aside className="sticky top-[42px] hidden h-[calc(100vh-42px)] w-[190px] shrink-0 flex-col overflow-y-auto px-2.5 pb-5 pt-6 md:flex">
      <Link href="/" className="mx-2.5 flex items-center gap-3" aria-label="AutoCogito home">
        <Mark size={42} color="#ff6a3d" />
        <span className="leading-none">
          <span className="sys block text-[11px] tracking-[0.5em] text-ink-2">Auto</span>
          <span className="disp mt-1 block text-[28px] uppercase tracking-[0.06em] text-sig neon-text">Cogito</span>
        </span>
      </Link>
      <div className="sys mx-2.5 mt-3 border-b border-sig pb-3 whitespace-nowrap text-[10px] normal-case tracking-[0.02em] text-ink-3">
        <span lang="ja">私的記録</span> / PRIVATE LOG
      </div>

      <nav className="mt-5 flex flex-col gap-1" aria-label="Main">
        {NAV.map(({ href, label, code }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`sys flex h-[38px] items-center gap-5 px-2.5 text-[11px] ${active ? "glass text-white" : "text-ink hover:bg-sig-soft"}`}
            >
              <span className={active ? "text-white" : "text-sig"}>{code}</span>
              {label}
            </Link>
          );
        })}
      </nav>

      <button
        onClick={() => window.dispatchEvent(new Event("open-palette"))}
        className="sys mx-2.5 mt-auto flex items-center gap-3 border border-line-strong px-3 py-3 text-left text-[11px] text-ink hover:border-sig"
      >
        <span>⌘ K</span> Command
        <span className="ml-auto text-ink-3" title="Press ? for all shortcuts">?</span>
      </button>

      <dl className="sys mx-2.5 mt-6 grid grid-cols-[auto_auto_1fr] gap-x-2 text-[10px] leading-[1.5] text-ink-3">
        <dt>Subject</dt><dd>/</dd><dd>01</dd>
        <dt>Records</dt><dd>/</dd><dd>{records.toLocaleString("en-GB")}</dd>
        <dt>Since</dt><dd>/</dd><dd>{since ? since.replaceAll("-", ".") : "—"}</dd>
      </dl>

      <div className="sys mx-2.5 mt-6 flex items-center gap-2 text-[10px] text-ink-2" title="All data stays on this machine">
        <span className="hud-pulse inline-block h-1.5 w-1.5 rounded-full bg-data" /> System online
      </div>
    </aside>
  );
}

/**
 * AutoCogito mark: three separate strokes that almost close into a triangle (the three cores)
 * around a single point (the self they observe). The gaps at the corners keep it open, a system still listening.
 */
export function Mark({ size = 30, color = "currentColor", glow = true }: { size?: number; color?: string; glow?: boolean }) {
  // triangle (20,5) (5.5,32) (34.5,32); each side trimmed 20% at both ends
  const seg = (a: [number, number], b: [number, number]) => {
    const t = 0.2;
    return `M${a[0] + (b[0] - a[0]) * t},${a[1] + (b[1] - a[1]) * t}L${a[0] + (b[0] - a[0]) * (1 - t)},${a[1] + (b[1] - a[1]) * (1 - t)}`;
  };
  const A: [number, number] = [20, 5], B: [number, number] = [5.5, 32], C: [number, number] = [34.5, 32];
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden fill="none"
      style={glow ? { filter: "drop-shadow(0 0 5px rgb(255 106 61 / 0.7))" } : undefined}>
      <path d={`${seg(A, B)}${seg(B, C)}${seg(C, A)}`} stroke={color} strokeWidth="2.6" strokeLinecap="square" />
      <rect x="17.6" y="20.6" width="4.8" height="4.8" transform="rotate(45 20 23)" fill={color} />
    </svg>
  );
}
