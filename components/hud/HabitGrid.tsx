import { addDays, fmtDate, today } from "@/lib/dates";

/**
 * Compliance bars: one row per habit, one cell per day.
 * done = solid bone, missed = dim block, not logged = faint outline.
 */
export function HabitGrid({
  logs, names, days = 28, streaks, showAxis = true,
}: {
  logs: { date: string; name: string; done: number }[]; names: string[]; days?: number; cell?: number;
  streaks?: Record<string, { current: number; best: number }>; showAxis?: boolean;
}) {
  const end = today();
  const dates = Array.from({ length: days }, (_, i) => addDays(end, i - days + 1));
  const map = new Map(logs.map((l) => [`${l.date}|${l.name}`, l.done]));
  const ticks = days > 30 ? [0, Math.floor(days / 3), Math.floor((2 * days) / 3), days - 1] : [0, days - 1];

  return (
    <div className="overflow-x-auto">
      <div className={`grid items-center gap-x-4 gap-y-3 ${streaks ? "grid-cols-[110px_minmax(0,1fr)_88px]" : "grid-cols-[90px_minmax(0,1fr)]"}`}>
        {streaks && (
          <>
            <span /><span />
            <span className="sys text-right text-[9px] text-ink-3">Current / best</span>
          </>
        )}
        {names.map((n) => (
          <div key={n} className="contents">
            <span className="sys truncate text-[10px] text-ink">{n.replace(/[-_]/g, " ")}</span>
            <div className="flex gap-[3px]">
              {dates.map((d) => {
                const v = map.get(`${d}|${n}`);
                return (
                  <span
                    key={d}
                    title={`${n} · ${fmtDate(d)} · ${v === 1 ? "done" : v === 0 ? "missed" : "not logged"}`}
                    className="h-[22px] min-w-[3px] flex-1"
                    style={
                      v === 1 ? { background: "var(--color-data)" }
                      : v === 0 ? { background: "rgb(197 224 155 / 0.14)" }
                      : { background: "transparent", boxShadow: "inset 0 0 0 1px rgb(197 224 155 / 0.1)" }
                    }
                  />
                );
              })}
            </div>
            {streaks && (
              <span className="sys text-right text-[11px] text-data">
                {String(streaks[n]?.current ?? 0).padStart(2, "0")}D / {String(streaks[n]?.best ?? 0).padStart(2, "0")}D
              </span>
            )}
          </div>
        ))}
        {showAxis && (
          <>
            <span />
            <div className="relative h-3">
              {ticks.map((i) => (
                <span key={i} className="sys absolute top-0 whitespace-nowrap text-[9px] text-ink-3"
                  style={{ left: `${(i / (days - 1)) * 100}%`, transform: i === days - 1 ? "translateX(-100%)" : i === 0 ? "none" : "translateX(-50%)" }}>
                  {fmtDate(dates[i], { day: "2-digit", month: "short" }).toUpperCase()}
                </span>
              ))}
            </div>
            {streaks && <span />}
          </>
        )}
      </div>
      <div className="sys mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[9px] text-ink-3">
        <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-2 bg-data" /> Complete</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-2 bg-data/15" /> Missed</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-2 w-2 ring-1 ring-inset ring-data/15" /> Not logged</span>
      </div>
    </div>
  );
}
