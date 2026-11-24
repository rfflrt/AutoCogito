import Link from "next/link";

/**
 * Console panel. `kicker` is accepted for compatibility but no longer drawn:
 * decorative codes made panels harder to scan.
 */
export function Panel({
  title, right, children, className = "", bodyClass = "p-4",
}: {
  title?: React.ReactNode; kicker?: string; right?: React.ReactNode; children: React.ReactNode; className?: string; bodyClass?: string;
}) {
  return (
    <section className={`hud-panel ${className}`}>
      {(title || right) && (
        <header className="hud-head flex min-h-11 items-center gap-3 border-b border-line px-4">
          <h2 className="font-cond text-[17px] font-semibold tracking-wide text-ink">{title}</h2>
          <div className="ml-auto flex items-center gap-2">{right}</div>
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end gap-4 border-b border-line-strong pb-5">
      <div className="min-w-0">
        <h1 className="font-display text-4xl font-extrabold leading-[1.02] tracking-tight text-ink md:text-[54px]">{title}</h1>
        {sub && <p className="mt-2 max-w-3xl text-[17px] text-ink-2">{sub}</p>}
      </div>
      {right && <div className="ml-auto flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

export function Empty({ children, href, cta }: { children: React.ReactNode; href?: string; cta?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center">
      <div className="max-w-md text-[17px] text-ink-2">{children}</div>
      {href && <Link href={href} className="hud-btn">{cta ?? "Start"}</Link>}
    </div>
  );
}

export function Meter({ value, max = 1, color = "var(--color-blue)" }: { value: number; max?: number; color?: string }) {
  const pct = Math.max(0, Math.min(1, value / max)) * 100;
  return (
    <div className="h-1.5 w-full bg-blue/10">
      <div className="h-full" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}
