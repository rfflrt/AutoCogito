import Link from "next/link";

export function Panel({
  title, kicker, right, children, className = "", bodyClass = "p-4",
}: {
  title?: React.ReactNode; kicker?: string; right?: React.ReactNode; children: React.ReactNode; className?: string; bodyClass?: string;
}) {
  return (
    <section className={`hud-panel ${className}`}>
      {(title || right) && (
        <header className="flex min-h-10 items-stretch border-b border-line">
          {kicker && (
            <span className="flex items-center bg-neon px-2 font-cond text-[11px] font-bold tracking-[0.12em] text-black">{kicker}</span>
          )}
          <h2 className="flex items-center px-3 font-cond text-[13px] font-semibold uppercase tracking-[0.18em] text-ink">{title}</h2>
          <div className="ml-auto flex items-center gap-2 pr-3">{right}</div>
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end gap-4 border-b border-line pb-5">
      <div className="flex items-stretch gap-4">
        <span className="w-1.5 shrink-0 bg-neon" aria-hidden />
        <div>
          <h1 className="font-display text-4xl font-extrabold uppercase leading-[0.95] tracking-tight text-ink md:text-5xl">{title}</h1>
          {sub && <p className="mt-2 text-ink-2">{sub}</p>}
        </div>
      </div>
      {right && <div className="ml-auto flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

export function Empty({ children, href, cta }: { children: React.ReactNode; href?: string; cta?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center">
      <div className="font-cond text-xs font-semibold uppercase tracking-[0.3em] text-neon">— no data —</div>
      <div className="max-w-md text-ink-2">{children}</div>
      {href && <Link href={href} className="hud-btn">{cta ?? "Start"}</Link>}
    </div>
  );
}

export function Meter({ value, max = 1, color = "var(--color-neon)" }: { value: number; max?: number; color?: string }) {
  const pct = Math.max(0, Math.min(1, value / max)) * 100;
  return (
    <div className="h-1 w-full bg-white/[0.07]">
      <div className="h-full" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}
