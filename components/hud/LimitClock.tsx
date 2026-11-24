"use client";

import { useEffect, useState } from "react";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Activity-limit countdown: time left until midnight to log today.
 * Turns hot red and blinks in the last 3 hours if today is not logged yet.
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

  return (
    <div suppressHydrationWarning>
      <div className="sys text-[11px] text-ink">{logged ? "Logged · time to midnight" : "Time remaining to midnight"}</div>
      <div className={`disp mt-1.5 text-[30px] tabular-nums ${urgent ? "hud-pulse text-bad" : "text-white"}`}>{text}</div>
    </div>
  );
}
