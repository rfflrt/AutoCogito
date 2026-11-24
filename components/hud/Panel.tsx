import Link from "next/link";

/**
 * Console module: black box, thin orange frame, solid orange name tab with a heavy rule.
 * `kicker` is accepted for compatibility and ignored.
 */
export function Panel({
  title, right, children, className = "", bodyClass = "p-4", tone = "signal",
}: {
  title?: React.ReactNode; kicker?: string; right?: React.ReactNode; children: React.ReactNode;
  className?: string; bodyClass?: string; tone?: "signal" | "alarm";
}) {
  const alarm = tone === "alarm";
  return (
    <section className={`hud-panel ${alarm ? "!border-bad/60" : ""} ${className}`}>
      {(title || right) && (
        <header className={`hud-head ${alarm ? "!border-bad" : ""}`}>
          {title && <h2 className={`hud-tab ${alarm ? "!bg-bad" : ""}`}>{title}</h2>}
          <div className="ml-auto flex items-center gap-3 px-3 text-sm">{right}</div>
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

/** Episode-title-card page header. */
export function PageHeader({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-8 border-b-2 border-neon pb-4">
      <h1 className="title-card text-[64px] text-ink md:text-[92px]">{title}</h1>
      {(sub || right) && (
        <div className="mt-3 flex flex-wrap items-end gap-x-8 gap-y-3">
          {sub && <p className="max-w-3xl text-[17px] text-ink-2">{sub}</p>}
          {right && <div className="ml-auto flex flex-wrap items-stretch gap-3">{right}</div>}
        </div>
      )}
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

/** Segmented bar gauge. */
export function Meter({ value, max = 1, color = "var(--color-neon)" }: { value: number; max?: number; color?: string }) {
  const pct = Math.max(0, Math.min(1, value / max)) * 100;
  return (
    <div className="h-2 w-full" style={{ background: "repeating-linear-gradient(90deg, rgb(255 255 255 / 0.1) 0 6px, transparent 6px 8px)" }}>
      <div className="h-full" style={{ width: `${pct}%`, background: `repeating-linear-gradient(90deg, ${color} 0 6px, transparent 6px 8px)` }} />
    </div>
  );
}
