"use client";

import { useEffect, useState } from "react";

/** "24 NOV 2026 / TUE" over "21:42:08 WET", ticking. */
export function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const tz = now ? new Intl.DateTimeFormat("en-GB", { timeZoneName: "short" }).formatToParts(now).find((p) => p.type === "timeZoneName")?.value : "";
  return (
    <div className="sys pt-5 text-right text-[11px] leading-[1.35] text-data" suppressHydrationWarning>
      <div>{now ? `${now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })} / ${now.toLocaleDateString("en-GB", { weekday: "short" })}` : " "}</div>
      <div>{now ? `${now.toLocaleTimeString("en-GB")} ${tz}` : " "}</div>
    </div>
  );
}
