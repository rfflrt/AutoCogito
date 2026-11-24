import { TrendingDown, TrendingUp } from "lucide-react";
import { Empty, Meter, PageHeader, Panel } from "@/components/hud/Panel";
import { computeInsights, type Insight } from "@/lib/insights";

export const dynamic = "force-dynamic";

const GROUPS: { kind: Insight["kind"][]; title: string; kicker: string }[] = [
  { kind: ["correlation"], title: "Signals that move together", kicker: "COR" },
  { kind: ["lagged"], title: "Yesterday → today", kicker: "LAG" },
  { kind: ["habit"], title: "Habits & mood", kicker: "HAB" },
  { kind: ["person", "place"], title: "People, places & mood", kicker: "SOC" },
  { kind: ["weekday"], title: "Weekly rhythm", kicker: "WK" },
];

export default async function InsightsPage() {
  const all = computeInsights();
  return (
    <>
      <PageHeader
        title="Insights"
        sub="Patterns found automatically in your own data. They are associations, not proof of cause, and they sharpen as you log more days."
      />
      {all.length === 0 ? (
        <Empty href="/write" cta="Log a day">Not enough data yet. Insights need about 10 days of metrics such as mood and sleep.</Empty>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {GROUPS.map((g) => {
            const items = all.filter((i) => g.kind.includes(i.kind));
            if (!items.length) return null;
            return (
              <Panel key={g.kicker} title={g.title} kicker={g.kicker}>
                <ul className="space-y-4">
                  {items.slice(0, 8).map((i) => (
                    <li key={i.title} className="flex gap-3">
                      {i.direction === "up" ? <TrendingUp size={18} className="mt-0.5 shrink-0 text-neon" /> : <TrendingDown size={18} className="mt-0.5 shrink-0 text-neon-2" />}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-semibold text-ink">{i.title}</span>
                          <span className="shrink-0 font-mono text-[10px] text-ink-3">{i.n} days</span>
                        </div>
                        <p className="text-sm text-ink-2">{i.detail}</p>
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="flex-1"><Meter value={i.strength} /></div>
                          <span className="font-mono text-[10px] text-ink-3">{i.strength > 0.5 ? "strong" : i.strength > 0.3 ? "moderate" : "weak"}</span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </Panel>
            );
          })}
        </div>
      )}
    </>
  );
}
