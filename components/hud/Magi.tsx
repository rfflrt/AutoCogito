import { AlertTriangle, CheckCircle2, CircleDashed, Eye } from "lucide-react";
import type { MagiResult, MagiSystem, Verdict } from "@/lib/magi";
import { fmtNum } from "./viz";

const STATE: Record<Verdict, { color: string; word: string; Icon: typeof CheckCircle2 }> = {
  nominal: { color: "#4d8dff", word: "NOMINAL", Icon: CheckCircle2 },
  watch: { color: "#ffb020", word: "WATCH", Icon: Eye },
  alert: { color: "#ff2d45", word: "ALERT", Icon: AlertTriangle },
  nodata: { color: "#5d6b8f", word: "NO DATA", Icon: CircleDashed },
};

// bevelled frame: outer polygon is the border, inner polygon the fill
const bevel = (b: number) =>
  `polygon(${b}px 0, calc(100% - ${b}px) 0, 100% ${b}px, 100% calc(100% - ${b}px), calc(100% - ${b}px) 100%, ${b}px 100%, 0 calc(100% - ${b}px), 0 ${b}px)`;

function Unit({ s }: { s: MagiSystem }) {
  const st = STATE[s.verdict];
  return (
    <div className="h-full p-[2px]" style={{ background: st.color, clipPath: bevel(22) }}>
      <div
        className="flex h-full flex-col gap-3 p-5"
        style={{ clipPath: bevel(21), background: `linear-gradient(160deg, ${st.color}33, ${st.color}0a 45%, transparent 70%), #08101f` }}
      >
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-[34px] font-extrabold leading-none text-ink">
            {s.name}<span className="ml-1 align-top font-cond text-base font-semibold" style={{ color: st.color }}>-{s.index}</span>
          </h3>
          <div className="flex items-center gap-1.5 font-cond text-xl font-bold tracking-[0.12em]" style={{ color: st.color }}>
            <st.Icon size={18} aria-hidden /> {st.word}
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-2 border-y border-white/10 py-2.5">
          {s.readings.map((r) => (
            <div key={r.label}>
              <dt className="text-[13px] text-ink-2">{r.label}</dt>
              <dd className="font-cond text-[28px] font-semibold leading-tight tabular-nums text-ink">
                {fmtNum(r.value)}<span className="ml-0.5 text-sm font-medium text-ink-3">{r.value === null ? "" : r.unit}</span>
              </dd>
            </div>
          ))}
        </dl>
        <ul className="space-y-1 text-[15px] leading-snug text-ink-2">
          {s.reasons.slice(0, 2).map((r) => <li key={r}>{r}</li>)}
        </ul>
      </div>
    </div>
  );
}

export function Magi({ data }: { data: MagiResult }) {
  const [mind, body, bonds] = data.systems;
  const all = data.judged > 0 && data.nominal === data.judged;
  return (
    <section aria-labelledby="magi-title">
      <div className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id="magi-title" className="font-display text-2xl font-extrabold text-ink">Consensus</h2>
        <p className="font-cond text-lg font-semibold tracking-wide" style={{ color: all ? "#4d8dff" : data.judged ? "#ffb020" : "#5d6b8f" }}>
          {data.judged ? `${data.nominal} of ${data.judged} nominal` : "awaiting data"}
        </p>
        <p className="basis-full text-ink-2 md:basis-auto">{data.summary}</p>
      </div>

      {/* triangle on wide screens, stack on small */}
      <div className="relative grid gap-4 lg:block lg:h-[560px]">
        <svg className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {[["24", "22", "76", "22"], ["24", "22", "50", "78"], ["76", "22", "50", "78"]].map(([x1, y1, x2, y2]) => (
            <line key={x1 + y1 + x2 + y2} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#4d8dff" strokeOpacity="0.5" strokeWidth="1.5" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <div className="lg:absolute lg:left-0 lg:top-0 lg:h-[262px] lg:w-[46%]"><Unit s={mind} /></div>
        <div className="lg:absolute lg:right-0 lg:top-0 lg:h-[262px] lg:w-[46%]"><Unit s={body} /></div>
        <div className="lg:absolute lg:bottom-0 lg:left-[27%] lg:h-[262px] lg:w-[46%]"><Unit s={bonds} /></div>
      </div>
    </section>
  );
}
