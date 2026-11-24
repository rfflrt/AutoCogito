"use client";

import { usePathname } from "next/navigation";
import { NAV } from "./nav";

function useSection() {
  const path = usePathname();
  return NAV.find((n) => (n.href === "/" ? path === "/" : path.startsWith(n.href)));
}

/** "SECTION 03" red tag + stripes, derived from the current route. */
export function SectionTag() {
  const s = useSection();
  return (
    <div className="mb-3 flex items-center gap-3">
      <span className="hud-tag py-0.5 pl-2 font-cond text-[11px] font-bold tracking-[0.22em]">SECTION {s?.code ?? "00"}</span>
      <span className="font-cond text-[11px] font-semibold uppercase tracking-[0.3em] text-blue">{s?.label ?? ""}</span>
      <span className="hud-stripe h-2.5 w-20 opacity-90" aria-hidden />
    </div>
  );
}

/** Giant outlined section numeral in the page header background. */
export function SectionNumber() {
  const s = useSection();
  return (
    <span aria-hidden className="hud-outline pointer-events-none absolute -top-6 right-0 select-none font-cond text-[150px] font-bold leading-none md:text-[190px]">
      {s?.code ?? ""}
    </span>
  );
}
