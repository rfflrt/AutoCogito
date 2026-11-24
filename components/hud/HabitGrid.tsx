import { addDays, fmtDate, today } from "@/lib/dates";

export function HabitGrid({
  logs, names, days = 28, cell = 14,
}: { logs: { date: string; name: string; done: number }[]; names: string[]; days?: number; cell?: number }) {
  const end = today();
  const dates = Array.from({ length: days }, (_, i) => addDays(end, i - days + 1));
  const map = new Map(logs.map((l) => [`${l.date}|${l.name}`, l.done]));
  const gap = 3, left = 96;
  return (
    <div>
      <svg viewBox={`0 0 ${left + days * (cell + gap)} ${names.length * (cell + gap) + 18}`} width="100%" style={{ maxWidth: left + days * (cell + gap) }} role="img" aria-label="Habit completion grid">
        {names.map((n, ri) => {
          return (
            <g key={n} transform={`translate(0,${ri * (cell + gap)})`}>
              <text x={0} y={cell - 3} fontSize={11} fill="var(--color-ink-2)" fontFamily="var(--font-mono)">{n.length > 11 ? n.slice(0, 10) + "…" : n}</text>
              {dates.map((d, ci) => {
                const v = map.get(`${d}|${n}`);
                const x = left + ci * (cell + gap);
                return (
                  <g key={d}>
                    {v === 1 ? (
                      <rect x={x} width={cell} height={cell} rx={3} fill="#0aa2c0" />
                    ) : v === 0 ? (
                      <rect x={x + 0.75} y={0.75} width={cell - 1.5} height={cell - 1.5} rx={3} fill="none" stroke="#0aa2c0" strokeOpacity={0.55} strokeWidth={1.5} />
                    ) : (
                      <circle cx={x + cell / 2} cy={cell / 2} r={1.5} fill="var(--color-ink-3)" />
                    )}
                    <rect x={x - 1} y={-1} width={cell + 2} height={cell + 2} fill="transparent">
                      <title>{`${n} · ${fmtDate(d)} · ${v === 1 ? "done" : v === 0 ? "missed" : "not logged"}`}</title>
                    </rect>
                  </g>
                );
              })}
            </g>
          );
        })}
        <text x={left} y={names.length * (cell + gap) + 12} fontSize={9} fill="var(--color-ink-3)" fontFamily="var(--font-mono)">{fmtDate(dates[0], { day: "2-digit", month: "short" })}</text>
        <text x={left + days * (cell + gap) - gap} y={names.length * (cell + gap) + 12} fontSize={9} textAnchor="end" fill="var(--color-ink-3)" fontFamily="var(--font-mono)">today</text>
      </svg>
      <div className="mt-1 flex gap-4 font-mono text-[10px] text-ink-3">
        <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#0aa2c0]" /> done</span>
        <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm border border-[#0aa2c0]/60" /> missed</span>
        <span className="flex items-center gap-1"><span className="inline-block h-1 w-1 rounded-full bg-ink-3" /> not logged</span>
      </div>
    </div>
  );
}
