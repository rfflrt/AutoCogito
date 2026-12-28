"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { NAV } from "./nav";
import { LockButton } from "./Lock";

/** Full-width status strip: system name on the left, storage status on the right. */
export function TopBar() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  return (
    <header className="sticky top-0 z-40">
      <div className="sys flex h-[42px] items-center gap-4 border-b border-sig bg-[#1d120c]/90 px-5 text-[11px] text-ink backdrop-blur"
        style={{ boxShadow: "0 0 18px -4px rgb(255 106 61 / 0.6), inset 0 -8px 16px -10px rgb(255 106 61 / 0.5)" }}>
        <button className="text-ink md:hidden" onClick={() => setOpen(!open)} aria-label="Menu">
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
        <span>AutoCogito</span>
        <span className="text-sig">/</span>
        <span className="hidden sm:inline">Personal instrumentality system</span>
        <span className="ml-auto hidden md:inline">Local storage: encrypted</span>
        <span className="hidden text-sig md:inline">•</span>
        <span className="hidden md:inline">No cloud sync</span>
        <span className="hidden text-sig md:inline">•</span>
        <LockButton className="ml-auto md:ml-0" />
      </div>
      {open && (
        <nav className="grid grid-cols-2 gap-px border-b border-line bg-line md:hidden">
          {NAV.map(({ href, label, code }) => (
            <Link key={href} href={href} className="sys flex items-center gap-3 bg-void px-4 py-3 text-ink-2 hover:text-ink">
              <span className="text-sig">{code}</span> {label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
