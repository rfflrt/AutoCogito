"use client";

import { useEffect, useState } from "react";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Activity-limit countdown: time left until midnight to log today.
 * Orange while counting, red in the last 3 hours, green once today is logged.
 */
export function LimitClock({ logged }: { logged: boolean }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const end = new Date(now);
      end.setHours(24, 0, 0, 0);
      setLeft(end.getTime() - now.getTime());
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  const s = left === null ? null : Math.floor(left / 1000);
  const text = s === null ? "--:--:--" : `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  const urgent = !logged && s !== null && s < 3 * 3600;
  const color = logged ? "#ababab" : urgent ? "#ff2a2a" : "#f2f2f2";

  return (
    <div className="border px-3 pb-2 pt-1.5" style={{ borderColor: color }} suppressHydrationWarning>
      <div className="sys flex items-center justify-between gap-6 text-xs" style={{ color }}>
        <span>{logged ? "Logged today" : "Time left to log today"}</span>
        <span className={urgent ? "hud-pulse" : ""}>{logged ? "Complete" : urgent ? "Limit" : "Active"}</span>
      </div>
      <div className="dot mt-1 text-[56px]" style={{ color }}>{text}</div>
    </div>
  );
}
