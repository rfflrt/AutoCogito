"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, CornerDownLeft, Minus, Plus, Trash2 } from "lucide-react";
import { parse, segments, setHabit, setMetric, toKey, type Token } from "@/lib/parser";
import type { MetricDef } from "@/lib/repo";
import { joinHeading, splitHeading } from "@/lib/entryText";
import { addDays, daysBetween, fmtDate, today } from "@/lib/dates";
import { PageHeader, Panel } from "@/components/hud/Panel";

interface Suggest {
  people: { key: string; name: string }[];
  places: { key: string; name: string }[];
  tags: string[];
  habits: string[];
  metrics: MetricDef[];
}

const PROMPTS = [
  "A private channel. Write freely; the system finds the signal.",
  "What made today different from yesterday?",
  "Who did you spend time with, and how did it feel?",
  "What drained your energy? What gave it back?",
  "One small win worth remembering.",
  "Where did your attention go?",
];

const tokCls: Record<Token["type"], string> = {
  // overlay must keep glyph widths identical to the textarea: colour only, no weight change
  person: "text-tok-person bg-data/10",
  place: "text-tok-place bg-warn/10",
  tag: "text-tok-tag",
  metric: "text-tok-metric",
  habit: "text-tok-habit",
};

const AC_LABEL = { "@": "Person matches", "~": "Person matches (mention)", "!": "Place matches", "#": "Topic matches" } as const;

const DRAFT_KEY = "autocogto-draft";
const editorFont = "font-mono text-[15px] leading-[1.4rem]";
const editorPad = "px-0 py-1";

export function Editor({ initial }: { initial: { id?: number; date: string; body: string } }) {
  const router = useRouter();
  const init = splitHeading(initial.body);
  const [date, setDate] = useState(initial.date);
  const [title, setTitle] = useState(init.title);
  const [text, setText] = useState(init.rest);
  const [saved, setSaved] = useState(initial.body);
  const [savedDate, setSavedDate] = useState(initial.date);
  const [autoAt, setAutoAt] = useState<string | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");
  const [sugg, setSugg] = useState<Suggest | null>(null);
  const [caret, setCaret] = useState(0);
  const [acIndex, setAcIndex] = useState(0);
  const [acPos, setAcPos] = useState<{ top: number; left: number } | null>(null);
  const [newHabit, setNewHabit] = useState("");
  const [clock, setClock] = useState("");
  const [cols, setCols] = useState<{ key: string; name: string; manual: boolean; byDate: boolean }[]>([]);
  const [pendingCols, setPendingCols] = useState<string[]>([]);
  const ta = useRef<HTMLTextAreaElement>(null);
  const mirrorMarker = useRef<HTMLSpanElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const prompt = useMemo(() => PROMPTS[new Date().getDate() % PROMPTS.length], []);
  const body = joinHeading(title, text);
  const todayStr = useMemo(() => today(), []);
  const dirty = body !== saved || date !== savedDate;

  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));
    tick();
    const t = setInterval(tick, 15000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    fetch("/api/suggest").then((r) => r.json()).then(setSugg).catch(() => {});
    if (!initial.id) {
      const d = localStorage.getItem(DRAFT_KEY);
      if (d && !initial.body) {
        const s = splitHeading(d);
        setTitle(s.title);
        setText(s.rest);
      }
    }
  }, [initial.id, initial.body]);

  useEffect(() => {
    if (!initial.id) localStorage.setItem(DRAFT_KEY, body);
  }, [body, initial.id]);

  // restore caret synchronously after programmatic edits (before the next keystroke lands)
  useLayoutEffect(() => {
    const pos = pendingCaret.current;
    if (pos === null || !ta.current) return;
    pendingCaret.current = null;
    ta.current.focus();
    ta.current.setSelectionRange(pos, pos);
    setCaret(pos);
  }, [text]);

  // auto-grow
  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = Math.max(300, el.scrollHeight) + "px";
  }, [text]);

  // warn on leave with unsaved changes
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty && body.trim()) e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty, body]);

  const parsed = useMemo(() => parse(body), [body]);
  const edit = (next: string) => { setText(next); setStatus("idle"); };

  /* ---------------------------------------------------- autocomplete */
  const ac = useMemo(() => {
    const before = text.slice(0, caret);
    const m = before.match(/(?:^|[^\p{L}\p{N}_])([@~!#])([\p{L}\p{N}_-]*)$/u);
    if (!m || !sugg) return null;
    const sym = m[1] as "@" | "~" | "!" | "#";
    const q = toKey(m[2]);
    const pool: { key: string; label: string }[] =
      sym === "@" || sym === "~" ? sugg.people.map((p) => ({ key: p.key, label: p.name }))
      : sym === "!" ? sugg.places.map((p) => ({ key: p.key, label: p.name }))
      : sugg.tags.map((t) => ({ key: t, label: t }));
    const items = pool
      .filter((p) => !q || p.key.startsWith(q) || p.key.includes(q) || p.label.toLowerCase().includes(q))
      .filter((p) => p.key !== q)
      .slice(0, 6);
    if (!items.length) return null;
    return { sym, start: caret - m[2].length, items };
  }, [text, caret, sugg]);

  useEffect(() => {
    setAcIndex(0);
    if (ac && mirrorMarker.current) {
      setAcPos({ top: mirrorMarker.current.offsetTop + 30, left: Math.min(mirrorMarker.current.offsetLeft, (ta.current?.clientWidth ?? 400) - 360) });
    } else setAcPos(null);
  }, [ac]);

  const applyAc = useCallback((label: string) => {
    if (!ac) return;
    const token = label.trim().replace(/\s+/g, "-");
    edit(text.slice(0, ac.start) + token + " " + text.slice(caret));
    pendingCaret.current = ac.start + token.length + 1;
  }, [ac, text, caret]);

  /* ---------------------------------------------------- save */
  /** silent = autosave: no navigation refresh, just persist and note the time */
  const save = useCallback(async (silent = false) => {
    if (!body.trim()) { setError("Write something first."); setStatus("error"); return; }
    setStatus("saving");
    setError("");
    try {
      const res = await fetch(initial.id ? `/api/entries/${initial.id}` : "/api/entries", {
        method: initial.id ? "PUT" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ date, body }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Save failed");
      setSaved(body);
      setSavedDate(date);
      setStatus("saved");
      if (silent) {
        setAutoAt(new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }));
        return;
      }
      if (!initial.id) {
        localStorage.removeItem(DRAFT_KEY);
        // collections picked before the first commit
        await Promise.all(pendingCols.map((k) => fetch(`/api/collections/${encodeURIComponent(k)}/entries`, {
          method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ entryId: json.id, on: true }),
        })));
        router.replace(`/write?id=${json.id}`);
      }
      router.refresh();
      fetch("/api/suggest").then((r) => r.json()).then(setSugg).catch(() => {});
    } catch (e) {
      setError((e as Error).message);
      setStatus("error");
    }
  }, [body, date, initial.id, router, pendingCols]);

  // which collections this entry is in (by hand, or through a date range)
  useEffect(() => {
    fetch(`/api/collections?date=${date}${initial.id ? `&entry=${initial.id}` : ""}`).then((r) => r.json()).then(setCols).catch(() => {});
  }, [date, initial.id]);

  const toggleCol = async (key: string, on: boolean) => {
    if (!initial.id) {
      setPendingCols((p) => (on ? [...p, key] : p.filter((k) => k !== key)));
      return;
    }
    setCols((cs) => cs.map((c) => (c.key === key ? { ...c, manual: on } : c)));
    await fetch(`/api/collections/${encodeURIComponent(key)}/entries`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ entryId: initial.id, on }),
    });
  };

  // autosave edits to an existing entry shortly after you stop typing
  useEffect(() => {
    // after a failed save, wait for the next edit (which resets status) instead of retrying in a loop
    if (!initial.id || !dirty || !body.trim() || status === "saving" || status === "error") return;
    const t = setTimeout(() => save(true), 1500);
    return () => clearTimeout(t);
  }, [body, date, dirty, initial.id, save, status]);

  const remove = async () => {
    if (!initial.id || !confirm("Delete this entry permanently?")) return;
    await fetch(`/api/entries/${initial.id}`, { method: "DELETE" });
    router.push("/timeline");
    router.refresh();
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === "s" || e.key === "Enter")) { e.preventDefault(); save(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [save]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!ac) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setAcIndex((i) => (i + 1) % ac.items.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAcIndex((i) => (i - 1 + ac.items.length) % ac.items.length); }
    else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); applyAc(ac.items[acIndex].label); }
    else if (e.key === "Escape") { setCaret(-1); }
  };

  const syncCaret = () => setCaret(ta.current?.selectionStart ?? 0);

  /* ---------------------------------------------------- metrics panel */
  const metricVal = (key: string) => parsed.metrics.find((m) => m.key === key)?.value ?? null;
  const ratings = (sugg?.metrics ?? []).filter((m) => m.type === "rating");
  const numbers = (sugg?.metrics ?? []).filter((m) => m.type === "number");
  const habitList = [...new Set([...(sugg?.habits ?? []), ...parsed.habits.map((h) => h.key)])];
  const habitState = (k: string) => parsed.habits.find((h) => h.key === k)?.done ?? null;
  const habitsDone = parsed.habits.filter((h) => h.done).length;
  const p2 = (n: number) => String(n).padStart(2, "0");
  const draftLine =
    status === "saving" ? "Committing…"
    : status === "error" ? "Save failed"
    : !dirty ? (autoAt ? `Autosaved ${autoAt}` : initial.id || status === "saved" ? "Record committed" : "Empty record")
    : initial.id ? "Unsaved · autosaving" : "Draft saved locally";

  return (
    <>
      <PageHeader
        crumb="Input / Daily record"
        title={initial.id ? "Edit record" : "Write"}
        sub={prompt}
        right={initial.id ? <button onClick={remove} className="hud-btn hud-btn-danger mt-4 !text-[15px]"><Trash2 size={14} /> Delete</button> : undefined}
      />
      {error && <div className="mb-4 border border-bad bg-bad/10 px-3 py-2 text-xs text-bad">{error}</div>}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_330px]">
        <div className="min-w-0 space-y-5">
          <Panel n={1} title="Free-text input" bodyClass="px-4 pb-4">
            <div className="sys flex flex-wrap items-center gap-x-5 gap-y-1 py-4 text-[10px] text-ink-2">
              <span className="flex items-center gap-1">
                <button type="button" onClick={() => setDate(addDays(date, -1))} className="px-1 text-ink-3 hover:text-ink" aria-label="Previous day" title="Previous day"><ChevronLeft size={14} /></button>
                <label className="relative flex cursor-pointer items-center gap-1.5 border border-line px-2 py-1 text-ink hover:border-line-strong" title="Pick the day this entry is for">
                  <CalendarDays size={12} />
                  {fmtDate(date, { weekday: "short", day: "2-digit", month: "short", year: "numeric" }).toUpperCase()}
                  <input type="date" value={date} max={todayStr} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Entry date"
                    onClick={(e) => { try { e.currentTarget.showPicker(); } catch {} }}
                    className="absolute inset-0 cursor-pointer opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full" />
                </label>
                <button type="button" onClick={() => setDate(addDays(date, 1))} disabled={date >= todayStr} className="px-1 text-ink-3 hover:text-ink disabled:opacity-30" aria-label="Next day" title="Next day"><ChevronRight size={14} /></button>
                {date !== todayStr && (
                  <>
                    <span className="ml-1 text-warn">Backdated · {daysBetween(date, todayStr)}d ago</span>
                    <button type="button" onClick={() => setDate(todayStr)} className="ml-1 text-ink-3 hover:text-ink">Today</button>
                  </>
                )}
              </span>
              <span suppressHydrationWarning>{clock}</span>
              <span>/</span>
              <span className={dirty ? "text-warn" : "text-data"}>{draftLine}</span>
            </div>

            <input
              value={title}
              onChange={(e) => { setTitle(e.target.value); setStatus("idle"); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); ta.current?.focus(); } }}
              placeholder="Title (optional)"
              aria-label="Title"
              className="disp mb-3 w-full bg-transparent text-[32px] text-ink outline-none placeholder:text-ink-3/60"
            />

            <div className="relative">
              {/* highlight layer */}
              <div aria-hidden className={`pointer-events-none absolute inset-0 whitespace-pre-wrap break-words ${editorFont} ${editorPad} text-ink`}>
                {segments(text).map((s, i) => (s.token ? <span key={i} className={s.token.type === "person" && !s.token.seen ? "text-tok-person opacity-60" : tokCls[s.token.type]}>{s.text}</span> : <span key={i}>{s.text}</span>))}
                {"\n"}
              </div>
              {/* caret mirror for autocomplete placement */}
              <div aria-hidden className={`invisible absolute inset-0 whitespace-pre-wrap break-words ${editorFont} ${editorPad}`}>
                {text.slice(0, Math.max(0, caret))}<span ref={mirrorMarker}>&#8203;</span>
              </div>
              <textarea
                ref={ta}
                value={text}
                onChange={(e) => { edit(e.target.value); setCaret(e.target.selectionStart); }}
                onKeyDown={onKeyDown}
                onKeyUp={(e) => { if (!["ArrowDown", "ArrowUp", "Enter", "Tab", "Escape"].includes(e.key) || !ac) syncCaret(); }}
                onClick={syncCaret}
                onBlur={() => setTimeout(() => setAcPos(null), 150)}
                spellCheck
                autoFocus={!!initial.id || !title}
                placeholder={"Long walk with @maya after work. We stopped at !kissa-orbit…  #connection\n\nmood:8 energy:6 sleep:6.5h [x]walk [ ]meditate"}
                className={`relative block w-full resize-none bg-transparent ${editorFont} ${editorPad} text-transparent caret-sig outline-none placeholder:text-ink-3 selection:bg-sig/30 selection:text-transparent`}
              />
              {ac && acPos && (
                <div className="absolute z-20 w-[340px] border border-line-strong bg-[#090c0a] shadow-[0_12px_40px_rgba(0,0,0,0.6)]" style={{ top: acPos.top, left: Math.max(0, acPos.left) }}>
                  <div className="sys px-3 pb-2 pt-3 text-[10px] text-sig">{AC_LABEL[ac.sym]}</div>
                  {ac.items.map((it, i) => (
                    <button
                      key={it.key}
                      onMouseDown={(e) => { e.preventDefault(); applyAc(it.label); }}
                      className={`grid w-full grid-cols-[120px_1fr] gap-3 px-3 py-2.5 text-left text-[13px] ${i === acIndex ? "bg-data text-[#0b100c]" : "text-ink-2 hover:bg-panel-2"}`}
                    >
                      <span>{ac.sym}{it.key}</span>
                      <span className="truncate">{ac.sym === "#" ? "" : it.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="sys mt-4 flex gap-6 border-t border-line pt-3 text-[9px] text-ink-3">
              <span>↑↓ Select</span><span>↵ Insert</span><span>Esc Dismiss</span>
              <span className="ml-auto">Private by default / Ctrl+S commit</span>
            </div>
          </Panel>

          <Panel n={4} title="Syntax guide">
            <div className="grid gap-x-10 gap-y-4 md:grid-cols-[auto_1fr]">
              <div className="grid grid-cols-3 gap-x-8 gap-y-1 text-[13px]">
                <span className="text-tok-person">@person</span><span className="text-tok-place">!place</span><span className="text-tok-tag">#topic</span>
                <span className="text-tok-metric">mood:8</span><span className="text-tok-metric">sleep:7.5h</span><span className="text-tok-metric">steps:8200</span>
                <span className="text-tok-habit">[x]habit</span><span className="col-span-2 text-tok-habit">[ ]habit → missed</span>
              </div>
              <p className="text-[11px] leading-relaxed text-ink-2">
                Plain language first. Structure is optional. A blank line starts a new moment: only things in the same paragraph get linked.
              </p>
            </div>
          </Panel>
        </div>

        <div className="min-w-0 space-y-5">
          <Panel n={2} title="Detected entities">
            <dl className="grid grid-cols-[72px_minmax(0,1fr)] gap-x-3 gap-y-1 text-[12px]">
              <Row k="Person" v={parsed.people.map((p) => <span key={p.key} className={`text-tok-person ${p.seen ? "" : "opacity-60"}`}>{p.seen ? "@" : "~"}{p.key} <span className="text-ink-2">{p.name}{p.seen ? "" : " · mentioned"}</span></span>)} />
              <Row k="Place" v={parsed.places.map((p) => <span key={p.key} className="text-tok-place">!{p.key} <span className="text-ink-2">{p.name}</span></span>)} />
              <Row k="Topic" v={parsed.tags.map((t) => <span key={t} className="text-tok-tag">#{t}</span>)} />
              <dt className="sys pt-0.5 text-[10px] text-ink-2">Metrics</dt>
              <dd className="text-data">{p2(parsed.metrics.length)} parsed <span className="text-ink-3">/</span> Habits {p2(parsed.habits.length)}</dd>
            </dl>
            <div className="sys mt-5 flex items-center gap-2 text-[9px] text-ink-3">
              <span className="hud-pulse inline-block h-1.5 w-1.5 rounded-full bg-data" /> Parsing live <span>/</span> No errors
            </div>
          </Panel>

          <Panel n={3} title="Ratings + numbers">
            <div className="space-y-4">
              {ratings.map((m) => {
                const v = metricVal(m.key);
                const min = m.min ?? 1, max = m.max ?? 10;
                const cur = v ?? Math.round((min + max) / 2);
                return (
                  <div key={m.key}>
                    <div className="flex items-center justify-between text-[13px]">
                      <label htmlFor={`r-${m.key}`} className="text-ink">{m.label}</label>
                      <span className="flex items-center gap-2 tabular-nums text-data">
                        {v === null ? <span className="text-ink-3">—</span> : <>{p2(v)} <span className="text-ink-3">/ {max}</span></>}
                        {v !== null && <button onClick={() => edit(setMetric(text, m.key, null))} className="sys text-[9px] text-ink-3 hover:text-bad" aria-label={`Clear ${m.label}`}>×</button>}
                      </span>
                    </div>
                    <input
                      id={`r-${m.key}`}
                      type="range" min={min} max={max} step={1}
                      value={cur}
                      onChange={(e) => edit(setMetric(text, m.key, Number(e.target.value)))}
                      className={`hud-range mt-1 ${v === null ? "opacity-35" : ""}`}
                      style={{ ["--fill" as string]: `${((cur - min) / (max - min)) * 100}%` }}
                    />
                  </div>
                );
              })}
              {numbers.map((m) => {
                const v = metricVal(m.key);
                const step = m.key === "steps" ? 500 : m.key === "sleep" ? 0.5 : 1;
                const set = (n: number | null) => edit(setMetric(text, m.key, n === null ? null : Math.max(0, Math.round(n * 100) / 100)));
                return (
                  <div key={m.key} className="flex items-center justify-between gap-3">
                    <label htmlFor={`n-${m.key}`} className="sys truncate text-[10px] text-ink-2">{m.label}{m.unit && <> / {m.unit}</>}</label>
                    <div className="flex items-center bg-[#090c0a]">
                      <button onClick={() => set((v ?? 0) - step)} className="px-2 py-1.5 text-ink-3 hover:text-ink" aria-label={`Decrease ${m.label}`}><Minus size={12} /></button>
                      <input
                        id={`n-${m.key}`}
                        type="number" inputMode="decimal" step="any"
                        value={v ?? ""}
                        onChange={(e) => set(e.target.value === "" ? null : Number(e.target.value))}
                        className="w-16 bg-transparent text-right text-[13px] tabular-nums text-data outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <button onClick={() => set((v ?? 0) + step)} className="px-2 py-1.5 text-ink-3 hover:text-ink" aria-label={`Increase ${m.label}`}><Plus size={12} /></button>
                    </div>
                  </div>
                );
              })}
              {!ratings.length && !numbers.length && <p className="text-[12px] text-ink-3">Metrics appear here once you define them in Settings.</p>}
            </div>
          </Panel>

          <Panel n={5} title="Habit check">
            <ul className="space-y-0.5 text-[13px]">
              {habitList.map((h) => {
                const s = habitState(h);
                return (
                  <li key={h}>
                    <button
                      onClick={() => edit(setHabit(text, h, s === null ? true : s ? false : null))}
                      title="click: done → missed → not logged"
                      className={`flex w-full gap-4 py-0.5 text-left hover:text-white ${s === true ? "text-data" : s === false ? "text-ink-3 line-through" : "text-ink-2"}`}
                    >
                      <span className="w-6 shrink-0">{s === true ? "[x]" : s === false ? "[ ]" : " · "}</span>
                      <span>{h.replace(/[-_]/g, " ")}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <form
              className="mt-3 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const k = toKey(newHabit.trim().replace(/\s+/g, "-"));
                if (k) edit(setHabit(text, k, true));
                setNewHabit("");
              }}
            >
              <input value={newHabit} onChange={(e) => setNewHabit(e.target.value)} placeholder="+ new habit" className="hud-input !py-1.5 !text-[12px]" />
            </form>
            <div className="sys mt-4 text-[9px] text-ink-3">{habitsDone} of {parsed.habits.length} complete</div>
          </Panel>

          <Panel n={6} title="Collections" right={<Link href="/collections" className="hud-link">Manage</Link>}>
            {cols.length ? (
              <ul className="space-y-0.5 text-[13px]">
                {cols.map((c) => {
                  const on = c.manual || pendingCols.includes(c.key);
                  return (
                    <li key={c.key}>
                      <button
                        onClick={() => !c.byDate && toggleCol(c.key, !on)}
                        disabled={c.byDate}
                        title={c.byDate ? "Included automatically: the entry's date is inside this collection's range" : on ? "Remove from collection" : "Add to collection"}
                        className={`flex w-full gap-4 py-0.5 text-left ${c.byDate ? "cursor-default text-warn" : on ? "text-data hover:text-white" : "text-ink-2 hover:text-white"}`}
                      >
                        <span className="w-6 shrink-0">{c.byDate ? "[~]" : on ? "[x]" : "[ ]"}</span>
                        <span className="truncate">{c.name}</span>
                        {c.byDate && <span className="sys ml-auto text-[9px]">by date</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : <p className="text-[12px] text-ink-3">No collections yet. Create one for a trip or a project.</p>}
            {!initial.id && pendingCols.length > 0 && <div className="sys mt-3 text-[9px] text-ink-3">Filed when you commit</div>}
          </Panel>

          <button onClick={() => save()} disabled={status === "saving"} className="hud-btn w-full !py-4 !text-[24px]">
            {status === "saving" ? "Committing…" : status === "saved" && !dirty ? "Record committed" : "Commit daily record"} <CornerDownLeft size={18} />
          </button>
        </div>
      </div>
    </>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode[] }) {
  return (
    <>
      <dt className="sys pt-0.5 text-[10px] text-ink-2">{k}</dt>
      <dd className="flex min-w-0 flex-col">{v.length ? v : <span className="text-ink-3">—</span>}</dd>
    </>
  );
}
