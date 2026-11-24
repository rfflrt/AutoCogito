import { MONTHS } from "@/lib/dates";
import { fmtNum } from "./viz";

/**
 * Labelled column chart in plain HTML: value above each bar, label below.
 * The last (or `highlight`) column is lit crimson.
 */
export function Columns({
  data, height = 170, highlight, digits = 1, barMax = 34,
}: { data: { label: string; value: number | null }[]; height?: number; highlight?: number; digits?: number; barMax?: number }) {
  const vals = data.map((d) => d.value ?? 0);
  const max = Math.max(...vals, 0.0001);
  const min = Math.min(...vals.filter((v) => v > 0));
  // for averages (mood) start the axis below the minimum so differences read; for counts start at 0
  const floor = digits > 0 && min > 0 && max - min < max * 0.5 ? Math.max(0, min - (max - min) * 1.2 - 0.5) : 0;
  const hi = highlight ?? data.length - 1;
  return (
    <div className="flex items-end gap-2" style={{ height: height + 40 }} role="img"
      aria-label={data.map((d) => `${d.label} ${d.value === null ? "no data" : fmtNum(d.value, digits)}`).join(", ")}>
      {data.map((d, i) => {
        const h = d.value ? ((d.value - floor) / (max - floor)) * height : 0;
        return (
          <div key={`${d.label}-${i}`} className="flex min-w-0 flex-1 flex-col items-center justify-end">
            <span className="mb-1.5 text-[10px] text-ink-3">{d.value === null || d.value === 0 ? "" : fmtNum(d.value, digits)}</span>
            <span className="w-full" style={{ height: Math.max(d.value ? 3 : 1, h), maxWidth: barMax, background: !d.value ? "var(--color-line)" : i === hi ? "var(--color-sig)" : "var(--color-data)" }} />
            <span className="sys mt-3 truncate text-[9px] text-ink-3">{d.label}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Last `n` months ending at `end` ("YYYY-MM"), zero-filled from sparse monthly rows. */
export function lastMonths(rows: { month: string; n: number }[], end: string, n = 11) {
  const map = new Map(rows.map((r) => [r.month, r.n]));
  const [y, m] = end.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(y, m - 1 - (n - 1 - i), 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return { label: MONTHS[d.getMonth()].toUpperCase(), value: map.get(key) ?? 0 };
  });
}
