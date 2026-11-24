import Link from "next/link";
import { Clock } from "./Clock";

/**
 * Hairline module: "01 / TITLE" in crimson over a thin rule.
 * `n` is the module number; `kicker` is accepted for compatibility and ignored.
 */
export function Panel({
  title, n, right, children, className = "", bodyClass = "p-4", tone = "signal", id,
}: {
  title?: React.ReactNode; n?: number | string; kicker?: string; right?: React.ReactNode; children: React.ReactNode;
  className?: string; bodyClass?: string; tone?: "signal" | "alarm"; id?: string;
}) {
  const alarm = tone === "alarm";
  return (
    <section id={id} className={`hud-panel ${alarm ? "!border-bad/70" : ""} ${className}`}>
      {(title || right) && (
        <header className="hud-head">
          {title && (
            <h2 className={`hud-tab ${alarm ? "!text-bad" : ""}`}>
              {n !== undefined && <>{String(n).padStart(2, "0")} / </>}{title}
            </h2>
          )}
          <div className="sys ml-auto flex items-center gap-3 text-[10px] text-ink-3">{right}</div>
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

/** Breadcrumb, giant crimson title, quiet subtitle, live clock on the right. */
export function PageHeader({
  title, crumb, sub, right, clock = true,
}: { title: string; crumb?: string; sub?: React.ReactNode; right?: React.ReactNode; clock?: boolean }) {
  return (
    <div className="mb-7 flex flex-wrap items-start gap-x-8 gap-y-4">
      <div className="min-w-0 flex-1">
        {crumb && <div className="sys mb-2 text-[11px] text-sig">{crumb}</div>}
        <h1 className="title-card text-[44px] text-sig md:text-[52px]">{title}</h1>
        {sub && <div className="mt-3 max-w-3xl text-[13px] text-ink-2">{sub}</div>}
      </div>
      <div className="flex flex-wrap items-start gap-4">
        {right}
        {clock && <div className="hidden md:block"><Clock /></div>}
      </div>
    </div>
  );
}

/** Lit crimson strip with labelled readouts. */
export function Banner({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`glass flex flex-wrap items-center gap-x-10 gap-y-3 px-5 py-4 ${className}`}>{children}</div>;
}

export function BannerStat({ label, value, className = "", big = true }: { label: React.ReactNode; value: React.ReactNode; className?: string; big?: boolean }) {
  return (
    <div className={className}>
      <div className="sys text-[11px] text-ink">{label}</div>
      <div className={`disp neon-text mt-1.5 uppercase text-white ${big ? "text-[30px]" : "text-[20px]"}`}>{value}</div>
    </div>
  );
}

export function Empty({ children, href, cta }: { children: React.ReactNode; href?: string; cta?: string }) {
  return (
    <div className="flex flex-col items-center gap-4 py-10 text-center">
      <div className="max-w-md text-[14px] text-ink-2">{children}</div>
      {href && <Link href={href} className="hud-btn">{cta ?? "Start"}</Link>}
    </div>
  );
}

/** Thin bar gauge. */
export function Meter({ value, max = 1, color = "var(--color-data)" }: { value: number; max?: number; color?: string }) {
  const pct = Math.max(0, Math.min(1, value / max)) * 100;
  return (
    <div className="h-1.5 w-full bg-line">
      <div className="h-full" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

/** "label ........ value" row used in readout lists. */
export function KV({ k, v, href, kCls = "text-data" }: { k: React.ReactNode; v: React.ReactNode; href?: string; kCls?: string }) {
  const inner = (
    <>
      <span className={`truncate ${kCls}`}>{k}</span>
      <span className="tabular-nums text-data">{v}</span>
    </>
  );
  return href ? (
    <Link href={href} className="grid grid-cols-[minmax(0,1fr)_auto] gap-6 py-0.5 hover:bg-panel-2">{inner}</Link>
  ) : (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-6 py-0.5">{inner}</div>
  );
}
