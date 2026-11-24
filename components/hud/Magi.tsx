import type { MagiResult, MagiSystem, Verdict } from "@/lib/magi";
import { fmtNum } from "./viz";

const STATE: Record<Verdict, { band: string; text: string; word: string }> = {
  // mono instrument: nominal is plain white; colour only when something needs you
  nominal: { band: "#f2f2f2", text: "#000", word: "Nominal" },
  watch: { band: "#ffb020", text: "#000", word: "Watch" },
  alert: { band: "#ff2a2a", text: "#000", word: "Alert" },
  nodata: { band: "#3a3a3a", text: "#f2f2f2", word: "No data" },
};

type Cut = "bottom" | "top-right" | "top-left";
// chamfer the corner(s) that face the MAGI hub
const SHAPE: Record<Cut, (c: number) => string> = {
  bottom: (c) => `polygon(0 0, 100% 0, 100% calc(100% - ${c}px), calc(100% - ${c}px) 100%, ${c}px 100%, 0 calc(100% - ${c}px))`,
  "top-right": (c) => `polygon(0 0, calc(100% - ${c}px) 0, 100% ${c}px, 100% 100%, 0 100%)`,
  "top-left": (c) => `polygon(${c}px 0, 100% 0, 100% 100%, 0 100%, 0 ${c}px)`,
};

function Unit({ s, cut }: { s: MagiSystem; cut: Cut }) {
  const st = STATE[s.verdict];
  return (
    <div className="h-full p-[2px]" style={{ background: st.band, clipPath: SHAPE[cut](40) }}>
      <div className="flex h-full flex-col bg-black" style={{ clipPath: SHAPE[cut](39) }}>
        <div className={`flex items-end justify-between gap-3 px-4 pb-1.5 pt-2 ${cut === "top-left" ? "pl-12" : ""} ${cut === "top-right" ? "pr-12" : ""}`}
          style={{ background: st.band, color: st.text }}>
          <h3 className="title-card text-[46px]">{s.name}<span className="sys ml-1 text-xl">-{s.index}</span></h3>
          <p className="sys pb-1 text-2xl">{st.word}</p>
        </div>
        <div className="flex flex-1 flex-col gap-3 px-4 py-3">
          <dl className="grid grid-cols-3 gap-3">
            {s.readings.map((r) => (
              <div key={r.label} className="border-l-2 border-line pl-2">
                <dt className="hud-label">{r.label}</dt>
                <dd className="dot text-[46px] text-ink">
                  {fmtNum(r.value)}<span className="sys ml-1 text-sm text-ink-3">{r.value === null ? "" : r.unit}</span>
                </dd>
              </div>
            ))}
          </dl>
          <ul className="space-y-0.5 text-[15px] leading-snug text-ink-2">
            {s.reasons.slice(0, 2).map((r) => <li key={r}>{r}</li>)}
          </ul>
        </div>
      </div>
    </div>
  );
}

function Hub({ nominal, judged }: { nominal: number; judged: number }) {
  return (
    <svg viewBox="0 0 160 140" className="h-full w-full" role="img" aria-label={`MAGI consensus ${nominal} of ${judged} nominal`}>
      <polygon points="40,2 120,2 158,70 120,138 40,138 2,70" fill="#000" stroke="#f2f2f2" strokeWidth="2" />
      <polygon points="46,12 114,12 147,70 114,128 46,128 13,70" fill="none" stroke="#f2f2f2" strokeOpacity="0.3" strokeWidth="1" strokeDasharray="2 3" />
      <text x="80" y="52" textAnchor="middle" fill="#ababab" fontSize="22" fontWeight="700" letterSpacing="4" style={{ fontFamily: "var(--font-barlow-cond)" }}>MAGI</text>
      <text x="80" y="102" textAnchor="middle" fill="#f2f2f2" fontSize="46" fontWeight="900" style={{ fontFamily: "var(--font-doto)", fontVariationSettings: '"ROND" 100, "wght" 900' }}>
        {judged ? `${nominal}/${judged}` : "—"}
      </text>
    </svg>
  );
}

export function Magi({ data }: { data: MagiResult }) {
  const [mind, body, bonds] = data.systems;
  const worst: Verdict = data.systems.some((s) => s.verdict === "alert") ? "alert"
    : data.systems.some((s) => s.verdict === "watch") ? "watch"
    : data.judged ? "nominal" : "nodata";
  const st = STATE[worst];
  return (
    <section aria-labelledby="magi-title">
      {/* consensus strip */}
      <div className="mb-6 flex flex-wrap items-stretch border-2" style={{ borderColor: st.band }}>
        <h2 id="magi-title" className="sys flex items-center px-3 py-1.5 text-lg" style={{ background: st.band, color: st.text }}>Consensus</h2>
        {worst === "alert" && <span className="hud-stripe w-10" aria-hidden />}
        <p className="flex flex-1 items-center px-4 py-1.5 text-[16px] text-ink">{data.summary}</p>
        <p className="sys flex items-center px-4 text-lg tabular-nums" style={{ color: st.band }}>
          {data.judged ? `${data.nominal} of ${data.judged} nominal` : "Awaiting data"}
        </p>
      </div>

      <div className="relative grid gap-4 lg:block lg:h-[600px]">
        <svg className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {[[50, 42, 50, 55], [44, 68, 40, 72], [56, 68, 60, 72]].map(([x1, y1, x2, y2]) => (
            <line key={`${x1}${y1}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#f2f2f2" strokeOpacity="0.6" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <div className="lg:absolute lg:left-[26%] lg:top-0 lg:h-[252px] lg:w-[48%]"><Unit s={body} cut="bottom" /></div>
        <div className="hidden lg:absolute lg:left-1/2 lg:top-[330px] lg:block lg:h-[124px] lg:w-[142px] lg:-translate-x-1/2"><Hub nominal={data.nominal} judged={data.judged} /></div>
        <div className="lg:absolute lg:bottom-0 lg:left-0 lg:h-[258px] lg:w-[40%]"><Unit s={mind} cut="top-right" /></div>
        <div className="lg:absolute lg:bottom-0 lg:right-0 lg:h-[258px] lg:w-[40%]"><Unit s={bonds} cut="top-left" /></div>
      </div>
    </section>
  );
}
