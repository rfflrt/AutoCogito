/**
 * Small building blocks that make the Insights page self-explaining:
 * a section heading with an intro, a "what this shows" line, a plain-language takeaway
 * and an optional "how it's calculated" fold.
 */

export function Section({ n, title, intro, children }: { n: string; title: string; intro: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mt-12 first:mt-0">
      <div className="mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-line pb-3">
        <span className="sys text-[11px] text-sig">{n}</span>
        <h2 className="title-card text-[28px] text-ink">{title}</h2>
        <p className="w-full max-w-3xl text-[12px] leading-relaxed text-ink-2">{intro}</p>
      </div>
      {children}
    </section>
  );
}

/** One line under the panel header: what the chart is. */
export function What({ children }: { children: React.ReactNode }) {
  return <p className="mb-4 text-[11.5px] leading-relaxed text-ink-2">{children}</p>;
}

/** The computed, plain-language reading of the panel. */
export function Takeaway({ children, tone = "data" }: { children: React.ReactNode; tone?: "data" | "sig" | "quiet" }) {
  const border = tone === "sig" ? "border-sig" : tone === "quiet" ? "border-line-strong" : "border-data";
  return <p className={`mt-4 border-l-2 ${border} bg-panel-2 px-3 py-2 text-[12px] leading-relaxed text-ink`}>{children}</p>;
}

/** Folded details on method: hidden until asked for. */
export function How({ children }: { children: React.ReactNode }) {
  return (
    <details className="group mt-3 text-[11px] text-ink-3">
      <summary className="sys cursor-pointer list-none text-[9px] hover:text-ink-2">
        <span className="group-open:hidden">+ How it’s calculated</span>
        <span className="hidden group-open:inline">− How it’s calculated</span>
      </summary>
      <div className="mt-2 space-y-1.5 leading-relaxed text-ink-2">{children}</div>
    </details>
  );
}

/** Correlation (r) in words. */
export function rWords(r: number | null): string {
  if (r === null) return "not enough data";
  const a = Math.abs(r);
  if (a < 0.1) return "no real link";
  const s = a < 0.3 ? "a weak" : a < 0.5 ? "a moderate" : "a strong";
  return `${s} ${r > 0 ? "positive" : "negative"} link`;
}

export const signed = (v: number, d = 1) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(d)}`;
export const pct = (v: number) => `${Math.round(v * 100)}%`;
export const WEEKDAYS = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];
