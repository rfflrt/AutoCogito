import Link from "next/link";
import { SectionNumber, SectionTag } from "./Section";

export function Panel({
  title, kicker, right, children, className = "", bodyClass = "p-4",
}: {
  title?: React.ReactNode; kicker?: string; right?: React.ReactNode; children: React.ReactNode; className?: string; bodyClass?: string;
}) {
  return (
    <section className={`hud-panel ${className}`}>
      {(title || right) && (
        <header className="hud-head flex min-h-10 items-stretch border-b border-line">
          {kicker && (
            <span className="hud-tag flex items-center pl-2.5 font-cond text-[11px] font-bold tracking-[0.14em]">{kicker}</span>
          )}
          <h2 className="flex items-center px-3 font-cond text-[13px] font-semibold uppercase tracking-[0.2em] text-ink">{title}</h2>
          <div className="ml-auto flex items-center gap-2 pr-5">{right}</div>
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="relative mb-8 overflow-hidden">
      <SectionNumber />
      <div className="relative flex flex-wrap items-end gap-4 pb-4">
        <div>
          <SectionTag />
          <h1 className="font-display text-4xl font-extrabold uppercase leading-[0.95] tracking-tight text-ink md:text-[52px]">{title}</h1>
          {sub && <p className="mt-2 max-w-3xl text-ink-2">{sub}</p>}
        </div>
        {right && <div className="ml-auto flex flex-wrap items-center gap-2">{right}</div>}
      </div>
      <div className="hud-ticks h-2 border-b border-line-strong" aria-hidden />
    </div>
  );
}

export function Empty({ children, href, cta }: { children: React.ReactNode; href?: string; cta?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center">
      <div className="flex items-center gap-2">
        <span className="hud-stripe h-2.5 w-10" aria-hidden />
        <span className="font-cond text-xs font-bold uppercase tracking-[0.3em] text-neon">no data</span>
        <span className="hud-stripe h-2.5 w-10" aria-hidden />
      </div>
      <div className="max-w-md text-ink-2">{children}</div>
      {href && <Link href={href} className="hud-btn">{cta ?? "Start"}</Link>}
    </div>
  );
}

export function Meter({ value, max = 1, color = "var(--color-blue)" }: { value: number; max?: number; color?: string }) {
  const pct = Math.max(0, Math.min(1, value / max)) * 100;
  return (
    <div className="h-1.5 w-full bg-blue/10">
      <div className="h-full" style={{ width: `${pct}%`, background: `repeating-linear-gradient(90deg, ${color} 0 5px, transparent 5px 7px)` }} />
    </div>
  );
}
