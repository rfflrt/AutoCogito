import { addDays, MONTHS, parseYmd, today } from "@/lib/dates";
import { div, seq } from "./viz";

export interface HeatDay { date: string; n: number; mood: number | null; words: number }

/**
 * GitHub/Daylio-style year grid. mode=count -> entries/words (sequential), mode=mood -> diverging around 5.5.
 */
export function Heatmap({
  data, mode = "count", from, to = today(), cell = 12, legendLeft,
}: { data: HeatDay[]; mode?: "count" | "mood"; from?: string; to?: string; cell?: number; legendLeft?: React.ReactNode }) {
  const end = parseYmd(to);
  const start = from ? parseYmd(from) : (() => { const d = new Date(end); d.setDate(d.getDate() - 364); return d; })();
  // align start to Monday
  const startDow = (start.getDay() + 6) % 7;
  const first = new Date(start);
  first.setDate(first.getDate() - startDow);
  const byDate = new Map(data.map((d) => [d.date, d]));
  const maxWords = Math.max(1, ...data.map((d) => d.words));
  const gap = 3;
  const weeks: { date: string; inRange: boolean }[][] = [];
  let cur = `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, "0")}-${String(first.getDate()).padStart(2, "0")}`;
  const startStr = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}`;
  while (cur <= to) {
    const week = [];
    for (let i = 0; i < 7; i++) {
      week.push({ date: cur, inRange: cur >= startStr && cur <= to });
      cur = addDays(cur, 1);
    }
    weeks.push(week);
  }
  const left = 22, top = 20;
  const w = left + weeks.length * (cell + gap);
  const h = top + 7 * (cell + gap);
  let lastMonth = -1;
  let lastLabelWeek = -10;

  return (
    <div className="overflow-x-auto">
      <svg width={w} height={h} className="block" role="img" aria-label={mode === "mood" ? "Mood by day" : "Entries by day"}>
        {["M", "", "W", "", "F", "", "S"].map((d, i) => (
          <text key={i} x={0} y={top + i * (cell + gap) + cell - 2} fontSize={9} fill="var(--color-ink-3)" fontFamily="var(--font-mono)">{d}</text>
        ))}
        {weeks.map((week, wi) => {
          const firstIn = week.find((d) => d.inRange);
          const m = parseYmd((firstIn ?? week[0]).date).getMonth();
          const label = m !== lastMonth && week.some((d) => d.inRange) && wi - lastLabelWeek >= 3 ? MONTHS[m] : null;
          if (m !== lastMonth && week.some((d) => d.inRange)) lastMonth = m;
          if (label) lastLabelWeek = wi;
          return (
            <g key={wi} transform={`translate(${left + wi * (cell + gap)},0)`}>
              {label && <text x={0} y={10} fontSize={9} fill="var(--color-ink-2)" fontFamily="var(--font-mono)">{label.toUpperCase()}</text>}
              {week.map((d, di) => {
                if (!d.inRange) return null;
                const v = byDate.get(d.date);
                const future = d.date > today();
                let fill = future ? "rgba(197,224,155,0.025)" : "rgba(197,224,155,0.07)";
                let tip = `${d.date} · ${future ? "upcoming" : "no entry"}`;
                if (v) {
                  if (mode === "mood") {
                    fill = v.mood === null ? "rgba(197,224,155,0.18)" : div(0.15 + 0.85 * ((v.mood - 1) / 9));
                    tip = `${d.date} · mood ${v.mood === null ? "—" : v.mood.toFixed(1)}`;
                  } else {
                    fill = seq(0.25 + 0.75 * Math.sqrt(v.words / maxWords));
                    tip = `${d.date} · ${v.n} entr${v.n === 1 ? "y" : "ies"} · ${v.words} words`;
                  }
                }
                return (
                  <a key={d.date} href={`/calendar?d=${d.date}`}>
                    <rect
                      y={top + di * (cell + gap)} width={cell} height={cell}
                      fill={fill}
                      className="transition-[stroke] hover:stroke-ink"
                      strokeWidth={1.5}
                    >
                      <title>{tip}</title>
                    </rect>
                  </a>
                );
              })}
            </g>
          );
        })}
      </svg>
      <div className="sys mt-3 flex items-center gap-2 text-[9px] text-ink-3">
        {legendLeft && <span className="mr-auto">{legendLeft}</span>}
        {mode === "mood" ? (
          <>
            <span>Low</span>
            {[0.15, 0.4, 0.65, 1].map((t) => <span key={t} className="inline-block h-2.5 w-2.5" style={{ background: div(t) }} />)}
            <span>High</span>
          </>
        ) : (
          <>
            <span>less</span>
            {[0.25, 0.5, 0.75, 1].map((t) => <span key={t} className="inline-block h-2.5 w-2.5 " style={{ background: seq(t) }} />)}
            <span>more written</span>
          </>
        )}
      </div>
    </div>
  );
}
