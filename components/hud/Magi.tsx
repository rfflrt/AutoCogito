import type { MagiResult, MagiSystem, Verdict } from "@/lib/magi";
import { fmtNum } from "./viz";
import { Panel } from "./Panel";

/** Verdicts as the MAGI would stamp them. */
const STATE: Record<Verdict, { color: string; word: string; kanji: string; vote: string }> = {
  nominal: { color: "#c5e09b", word: "Nominal", kanji: "承認", vote: "Approve" },
  watch: { color: "#f0c050", word: "Watch", kanji: "保留", vote: "Hold" },
  alert: { color: "#ff3b3b", word: "Alert", kanji: "否決", vote: "Reject" },
  nodata: { color: "#5f6a60", word: "No vote", kanji: "待機", vote: "Standby" },
};

/** Each life system runs on one of the three cores, like the original trio. */
const CORE: Record<MagiSystem["id"], { name: string; n: number }> = {
  mind: { name: "MELCHIOR", n: 1 },
  bonds: { name: "BALTHASAR", n: 2 },
  body: { name: "CASPER", n: 3 },
};

type Cut = "bottom" | "top-right" | "top-left";
const C = 46;
const SHAPE: Record<Cut, (c: number) => string> = {
  bottom: (c) => `polygon(0 0, 100% 0, 100% calc(100% - ${c}px), calc(100% - ${c}px) 100%, ${c}px 100%, 0 calc(100% - ${c}px))`,
  "top-right": (c) => `polygon(0 0, calc(100% - ${c}px) 0, 100% ${c}px, 100% 100%, 0 100%)`,
  "top-left": (c) => `polygon(${c}px 0, 100% 0, 100% 100%, 0 100%, 0 ${c}px)`,
};

function Core({ s, cut }: { s: MagiSystem; cut: Cut }) {
  const st = STATE[s.verdict];
  const core = CORE[s.id];
  const lines = s.readings.filter((r) => r.value !== null).slice(0, 3);
  return (
    // the drop-shadow on the wrapper survives the clip-path below it: that is the neon edge
    <div className="h-full" style={{ filter: `drop-shadow(0 0 7px ${st.color}88)` }}>
      <div className="h-full p-[1.5px]" style={{ background: st.color, clipPath: SHAPE[cut](C) }}>
        <div
          className={`relative flex h-full flex-col px-5 py-4 ${cut === "top-left" ? "pl-14" : ""} ${cut === "top-right" ? "pr-14" : ""}`}
          style={{
            clipPath: SHAPE[cut](C - 0.6),
            background: `color-mix(in srgb, ${st.color} 9%, #0b100c)`,
            boxShadow: `inset 0 0 38px -12px ${st.color}`,
          }}
        >
          {s.verdict === "alert" && <span className="hud-stripe absolute inset-x-0 top-0 h-1.5" aria-hidden />}
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="title-card text-[30px] leading-none" style={{ color: st.color, textShadow: `0 0 12px ${st.color}99` }}>
                {core.name}<span className="ml-1.5 text-[20px]">· {core.n}</span>
              </h3>
              <div className="sys mt-1 text-[10px] text-ink-2">{s.name} / last 7 days vs 30</div>
            </div>
            <div className="text-right" style={{ color: st.color, textShadow: `0 0 14px ${st.color}aa` }}>
              <div lang="ja" className="text-[30px] font-bold leading-none tracking-[0.08em]">{st.kanji}</div>
              <div className="sys mt-1 text-[10px]">{st.vote}</div>
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-3">
            {lines.map((r) => (
              <div key={r.label} className="border-l pl-2" style={{ borderColor: `${st.color}55` }}>
                <dt className="sys truncate text-[9px] text-ink-2">{r.label}</dt>
                <dd className="num mt-1 text-[26px] text-ink">
                  {fmtNum(r.value)}<span className="ml-0.5 text-[12px] text-ink-3">{r.unit === "h" ? "h" : ""}</span>
                </dd>
                <dd className="text-[10px] tabular-nums text-ink-3">
                  {r.delta === undefined || r.delta === null || Math.abs(r.delta) < 0.05 ? " " : `${r.delta > 0 ? "↑" : "↓"}${fmtNum(Math.abs(r.delta))} vs base`}
                </dd>
              </div>
            ))}
          </dl>
          <p className={`mt-auto pt-3 text-[11px] leading-snug text-ink-2 ${cut === "bottom" ? "px-8 text-center" : ""}`}>{s.reasons.slice(0, 2).join(" ")}</p>
        </div>
      </div>
    </div>
  );
}

export function Magi({ data, n = 1 }: { data: MagiResult; n?: number }) {
  const by = Object.fromEntries(data.systems.map((s) => [s.id, s])) as Record<MagiSystem["id"], MagiSystem>;
  const judged = data.systems.filter((s) => s.verdict !== "nodata");
  const flagged = judged.filter((s) => s.verdict !== "nominal");
  // majority vote, as the three cores would cast it
  const verdict: Verdict = !judged.length ? "nodata"
    : data.nominal * 2 > judged.length ? "nominal"
    : flagged.some((s) => s.verdict === "alert") ? "alert" : "watch";
  const st = STATE[verdict];
  const tag = "sys mb-2 inline-block border border-sig px-3 py-0.5 text-[18px] tracking-[0.3em] text-sig neon-text";
  const tagGlow = { boxShadow: "0 0 10px -2px rgb(255 106 61 / 0.6)" };

  return (
    <Panel n={n} title="MAGI — tri-core assessment" right="7d vs 30d baseline" bodyClass="p-4">
      <div className="relative grid gap-4 lg:block lg:h-[560px]">
        {/* 提訴 / submission, top left */}
        <div className="sys hidden text-[10px] leading-[1.7] text-ink-2 lg:absolute lg:left-0 lg:top-0 lg:block">
          <div lang="ja" className={tag} style={tagGlow}>提訴</div>
          <div>Code: 7D/30D</div>
          <div>File: MAGI_SYS</div>
          <div>Cores: {judged.length} / 3 voting</div>
          <div>Priority: AAA</div>
        </div>

        {/* 決議 / resolution, top right */}
        <div className="hidden text-right lg:absolute lg:right-0 lg:top-0 lg:block">
          <div lang="ja" className={tag} style={tagGlow}>決議</div>
          <div className="border px-4 py-2 text-center"
            style={{ borderColor: st.color, color: st.color, background: `${st.color}14`, boxShadow: `0 0 14px -2px ${st.color}99`, textShadow: `0 0 12px ${st.color}aa` }}>
            <div lang="ja" className="text-[30px] font-bold leading-none tracking-[0.1em]">{st.kanji}</div>
            <div className="sys mt-1 text-[10px]">{st.vote}</div>
          </div>
        </div>

        {/* links between neighbouring cores: chamfer to chamfer, and between the two lower cores */}
        <svg className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {[[27.5, 37.5, 37.8, 62.5], [72.5, 37.5, 62.2, 62.5], [40, 81, 60, 81]].map(([x1, y1, x2, y2]) => (
            <g key={`${x1}${y1}`}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#ff6a3d" strokeWidth="5" strokeOpacity="0.14" vectorEffect="non-scaling-stroke" />
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#ff6a3d" strokeWidth="1.5" strokeOpacity="0.9" vectorEffect="non-scaling-stroke" />
            </g>
          ))}
        </svg>

        <div className="lg:absolute lg:left-[25%] lg:top-0 lg:h-[230px] lg:w-[50%]"><Core s={by.bonds} cut="bottom" /></div>

        <div className="hidden lg:absolute lg:left-1/2 lg:top-[292px] lg:block lg:-translate-x-1/2 lg:text-center">
          <div className="title-card text-[46px] leading-none tracking-[0.12em] text-sig neon-text">MAGI</div>
          <div className="sys mt-1 text-[10px] text-ink-2">{judged.length ? `${data.nominal} / ${judged.length} nominal` : "Awaiting data"}</div>
        </div>

        <div className="lg:absolute lg:bottom-0 lg:left-0 lg:h-[230px] lg:w-[40%]"><Core s={by.body} cut="top-right" /></div>
        <div className="lg:absolute lg:bottom-0 lg:right-0 lg:h-[230px] lg:w-[40%]"><Core s={by.mind} cut="top-left" /></div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1 border px-4 py-2" role="status"
        style={{ borderColor: st.color, color: st.color, background: `${st.color}12`, boxShadow: `0 0 12px -3px ${st.color}aa` }}>
        <span className="disp text-[19px] uppercase" style={{ textShadow: `0 0 10px ${st.color}99` }}>Consensus: {st.word}</span>
        <span className="sys ml-auto text-[10px]">
          {judged.length ? `${data.nominal} / ${judged.length} cores nominal` : "Awaiting data"}
          {flagged.length > 0 && <> • {flagged.map((s) => `${CORE[s.id].name} (${s.name})`).join(" + ")} require{flagged.length === 1 ? "s" : ""} attention</>}
        </span>
      </div>
    </Panel>
  );
}
