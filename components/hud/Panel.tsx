import Link from "next/link";

export function Panel({
  title, kicker, right, children, className = "", bodyClass = "p-4",
}: {
  title?: React.ReactNode; kicker?: string; right?: React.ReactNode; children: React.ReactNode; className?: string; bodyClass?: string;
}) {
  return (
    <section className={`hud-panel ${className}`}>
      {(title || right) && (
        <header className="flex items-center gap-3 border-b border-line px-4 py-2.5">
          {kicker && <span className="font-mono text-[10px] text-neon">{kicker}</span>}
          <h2 className="font-display text-[11px] font-semibold uppercase tracking-[0.2em] text-ink-2">{title}</h2>
          <div className="ml-auto flex items-center gap-2">{right}</div>
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end gap-4">
      <div>
        <div className="hud-label mb-1">{"// autocogto"}</div>
        <h1 className="font-display text-2xl font-bold uppercase tracking-[0.12em] text-ink hud-glow md:text-3xl">{title}</h1>
        {sub && <p className="mt-1 text-ink-2">{sub}</p>}
      </div>
      {right && <div className="ml-auto flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

export function Empty({ children, href, cta }: { children: React.ReactNode; href?: string; cta?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center">
      <div className="font-mono text-xs uppercase tracking-widest text-ink-3">[ no data ]</div>
      <div className="max-w-md text-ink-2">{children}</div>
      {href && <Link href={href} className="hud-btn">{cta ?? "Start"}</Link>}
    </div>
  );
}

export function Meter({ value, max = 1, color = "var(--color-neon)" }: { value: number; max?: number; color?: string }) {
  const pct = Math.max(0, Math.min(1, value / max)) * 100;
  return (
    <div className="h-1 w-full overflow-hidden rounded-full bg-line">
      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color, boxShadow: `0 0 8px ${color}` }} />
    </div>
  );
}
