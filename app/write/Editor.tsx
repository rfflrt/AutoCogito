"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, Hash, MapPin, Plus, Save, Trash2, User } from "lucide-react";
import { parse, segments, setHabit, setMetric, tokenize, toKey, type Token } from "@/lib/parser";
import type { MetricDef } from "@/lib/repo";
import { PageHeader, Panel } from "@/components/hud/Panel";

interface Suggest {
  people: { key: string; name: string }[];
  places: { key: string; name: string }[];
  tags: string[];
  habits: string[];
  metrics: MetricDef[];
}

const PROMPTS = [
  "What made today different from yesterday?",
  "Who did you spend time with, and how did it feel?",
  "What drained your energy? What gave it back?",
  "One small win worth remembering.",
  "What are you looking forward to?",
  "Something you learned today.",
  "Where did your attention go?",
];

const tokCls: Record<Token["type"], string> = {
  // overlay must keep glyph widths identical to the textarea: underline/background only, no weight change
  person: "text-tok-person bg-white/10 underline underline-offset-4",
  place: "text-tok-place bg-white/10 underline decoration-dotted underline-offset-4",
  tag: "text-tok-tag",
  metric: "text-tok-metric",
  habit: "text-tok-habit",
};

const DRAFT_KEY = "autocogto-draft";
const editorFont = "font-mono text-[15px] leading-7";
const editorPad = "px-4 py-3";

export function Editor({ initial }: { initial: { id?: number; date: string; body: string } }) {
  const router = useRouter();
  const [date, setDate] = useState(initial.date);
  const [body, setBody] = useState(initial.body);
  const [saved, setSaved] = useState(initial.body);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");
  const [sugg, setSugg] = useState<Suggest | null>(null);
  const [caret, setCaret] = useState(0);
  const [acIndex, setAcIndex] = useState(0);
  const [acPos, setAcPos] = useState<{ top: number; left: number } | null>(null);
  const [newHabit, setNewHabit] = useState("");
  const ta = useRef<HTMLTextAreaElement>(null);
  const mirrorMarker = useRef<HTMLSpanElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const prompt = useMemo(() => PROMPTS[new Date().getDate() % PROMPTS.length], []);
  const dirty = body !== saved || date !== initial.date;

  useEffect(() => {
    fetch("/api/suggest").then((r) => r.json()).then(setSugg).catch(() => {});
    if (!initial.id) {
      const d = localStorage.getItem(DRAFT_KEY);
      if (d && !initial.body) setBody(d);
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
  }, [body]);

  // auto-grow
  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = Math.max(320, el.scrollHeight) + "px";
  }, [body]);

  // warn on leave with unsaved changes
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty && body.trim()) e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty, body]);

  const parsed = useMemo(() => parse(body), [body]);

  /* ---------------------------------------------------- autocomplete */
  const ac = useMemo(() => {
    const before = body.slice(0, caret);
    const m = before.match(/(?:^|[^\p{L}\p{N}_])([@!#])([\p{L}\p{N}_-]*)$/u);
    if (!m || !sugg) return null;
    const sym = m[1] as "@" | "!" | "#";
    const q = toKey(m[2]);
    const pool: { key: string; label: string }[] =
      sym === "@" ? sugg.people.map((p) => ({ key: p.key, label: p.name }))
      : sym === "!" ? sugg.places.map((p) => ({ key: p.key, label: p.name }))
      : sugg.tags.map((t) => ({ key: t, label: t }));
    const items = pool
      .filter((p) => !q || p.key.startsWith(q) || p.key.includes(q) || p.label.toLowerCase().includes(q))
      .filter((p) => p.key !== q)
      .slice(0, 7);
    if (!items.length) return null;
    return { sym, start: caret - m[2].length, items };
  }, [body, caret, sugg]);

  useEffect(() => {
    setAcIndex(0);
    if (ac && mirrorMarker.current) {
      setAcPos({ top: mirrorMarker.current.offsetTop + 28, left: Math.min(mirrorMarker.current.offsetLeft, (ta.current?.clientWidth ?? 400) - 240) });
    } else setAcPos(null);
  }, [ac]);

  const applyAc = useCallback((label: string) => {
    if (!ac) return;
    const token = label.trim().replace(/\s+/g, "-");
    const next = body.slice(0, ac.start) + token + " " + body.slice(caret);
    setBody(next);
    pendingCaret.current = ac.start + token.length + 1;
  }, [ac, body, caret]);

  /* ---------------------------------------------------- save */
  const save = useCallback(async () => {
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
      setStatus("saved");
      if (!initial.id) {
        localStorage.removeItem(DRAFT_KEY);
        router.replace(`/write?id=${json.id}`);
      }
      router.refresh();
      fetch("/api/suggest").then((r) => r.json()).then(setSugg).catch(() => {});
    } catch (e) {
      setError((e as Error).message);
      setStatus("error");
    }
  }, [body, date, initial.id, router]);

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

  return (
    <>
      <PageHeader
        title={initial.id ? "Edit entry" : "New entry"}
        sub={<span className="italic text-ink-3">{prompt}</span>}
        right={
          <>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="hud-input !w-auto" aria-label="Entry date" />
            {initial.id && <button onClick={remove} className="hud-btn hud-btn-danger"><Trash2 size={14} /> Delete</button>}
            <button onClick={save} disabled={status === "saving"} className="hud-btn">
              {status === "saved" && !dirty ? <Check size={14} /> : <Save size={14} />}
              {status === "saving" ? "Saving…" : status === "saved" && !dirty ? "Saved" : "Save"}
            </button>
          </>
        }
      />
      {error && <div className="mb-3 border border-bad/40 bg-bad/10 px-3 py-2 font-mono text-xs text-bad">{error}</div>}

      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Panel title="Log" kicker="W1" bodyClass="p-0" right={<span className="hud-label">{dirty ? "● unsaved" : "synced"} · ctrl+s</span>}>
            <div className="relative">
              {/* highlight layer */}
              <div aria-hidden className={`pointer-events-none absolute inset-0 whitespace-pre-wrap break-words ${editorFont} ${editorPad} text-ink`}>
                {segments(body).map((s, i) => (s.token ? <span key={i} className={tokCls[s.token.type]}>{s.text}</span> : <span key={i}>{s.text}</span>))}
                {"\n"}
              </div>
              {/* caret mirror for autocomplete placement */}
              <div aria-hidden className={`invisible absolute inset-0 whitespace-pre-wrap break-words ${editorFont} ${editorPad}`}>
                {body.slice(0, Math.max(0, caret))}<span ref={mirrorMarker}>&#8203;</span>
              </div>
              <textarea
                ref={ta}
                value={body}
                onChange={(e) => { setBody(e.target.value); setCaret(e.target.selectionStart); setStatus("idle"); }}
                onKeyDown={onKeyDown}
                onKeyUp={(e) => { if (!["ArrowDown", "ArrowUp", "Enter", "Tab", "Escape"].includes(e.key) || !ac) syncCaret(); }}
                onClick={syncCaret}
                onBlur={() => setTimeout(() => setAcPos(null), 150)}
                spellCheck
                autoFocus
                placeholder={"Today I had coffee with @Ana at !Cafe-Luso… #work\n\nmood:7 energy:6 sleep:7.5 [x]meditate"}
                className={`relative block w-full resize-none bg-transparent ${editorFont} ${editorPad} text-transparent caret-neon outline-none placeholder:text-ink-3 selection:bg-neon/25 selection:text-transparent`}
              />
              {ac && acPos && (
                <div className="absolute z-20 w-60 overflow-hidden rounded-none border border-line-strong bg-panel" style={{ top: acPos.top, left: Math.max(8, acPos.left) }}>
                  {ac.items.map((it, i) => (
                    <button
                      key={it.key}
                      onMouseDown={(e) => { e.preventDefault(); applyAc(it.label); }}
                      className={`flex w-full items-center gap-2 px-3 py-1.5 text-left font-mono text-sm ${i === acIndex ? "bg-neon/15 text-ink" : "text-ink-2"}`}
                    >
                      {ac.sym === "@" ? <User size={13} className="text-tok-person" /> : ac.sym === "!" ? <MapPin size={13} className="text-tok-place" /> : <Hash size={13} className="text-tok-tag" />}
                      {it.label}
                    </button>
                  ))}
                  <div className="border-t border-line px-3 py-1 font-mono text-[10px] text-ink-3">↑↓ · enter/tab · esc</div>
                </div>
              )}
            </div>
          </Panel>

          <Panel title="Detected" kicker="W2">
            <div className="flex flex-wrap gap-1.5">
              {parsed.people.map((p) => <span key={p.key} className="hud-chip"><User size={11} className="text-tok-person" />{p.name}</span>)}
              {parsed.places.map((p) => <span key={p.key} className="hud-chip"><MapPin size={11} className="text-tok-place" />{p.name}</span>)}
              {parsed.tags.map((t) => <span key={t} className="hud-chip"><Hash size={11} className="text-tok-tag" />{t}</span>)}
              {parsed.metrics.map((m) => <span key={m.key} className="hud-chip"><span className="text-tok-metric">{m.key}</span>{m.value ?? m.text}</span>)}
              {parsed.habits.map((h) => <span key={h.key} className="hud-chip"><span className="text-tok-habit">{h.done ? "◉" : "○"}</span>{h.key}</span>)}
              {tokenize(body).length === 0 && <span className="text-sm text-ink-3">Nothing tagged yet. Use @person, !place, #tag, key:value, [x]habit.</span>}
            </div>
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title="Ratings" kicker="M1">
            <div className="space-y-4">
              {ratings.map((m) => {
                const v = metricVal(m.key);
                const min = m.min ?? 1, max = m.max ?? 10;
                return (
                  <div key={m.key}>
                    <div className="mb-1 flex items-center justify-between">
                      <label htmlFor={`r-${m.key}`} className="hud-label">{m.label}</label>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm tabular-nums text-ink">{v ?? "—"}<span className="text-ink-3">{m.unit}</span></span>
                        {v !== null && <button onClick={() => setBody(setMetric(body, m.key, null))} className="font-mono text-[10px] text-ink-3 hover:text-bad">clear</button>}
                      </div>
                    </div>
                    <input
                      id={`r-${m.key}`}
                      type="range" min={min} max={max} step={1}
                      value={v ?? Math.round((min + max) / 2)}
                      onChange={(e) => setBody(setMetric(body, m.key, Number(e.target.value)))}
                      className={`w-full ${v === null ? "opacity-40" : ""}`}
                    />
                  </div>
                );
              })}
            </div>
          </Panel>

          <Panel title="Measures" kicker="M2">
            <div className="grid grid-cols-2 gap-3">
              {numbers.map((m) => {
                const v = metricVal(m.key);
                return (
                  <label key={m.key} className="block">
                    <span className="hud-label">{m.label}{m.unit && <span className="normal-case"> ({m.unit})</span>}</span>
                    <input
                      type="number" inputMode="decimal" step="any"
                      value={v ?? ""}
                      onChange={(e) => setBody(setMetric(body, m.key, e.target.value === "" ? null : Number(e.target.value)))}
                      className="hud-input mt-1 !py-1"
                    />
                  </label>
                );
              })}
            </div>
          </Panel>

          <Panel title="Habits" kicker="M3">
            <div className="flex flex-wrap gap-1.5">
              {habitList.map((h) => {
                const s = habitState(h);
                return (
                  <button
                    key={h}
                    onClick={() => setBody(setHabit(body, h, s === null ? true : s ? false : null))}
                    title="click: done → missed → not logged"
                    className={`hud-chip cursor-pointer ${s === true ? "!border-tok-habit !text-ink bg-tok-habit/15" : s === false ? "!border-tok-habit/40 line-through" : ""}`}
                  >
                    <span className="text-tok-habit">{s === true ? "◉" : s === false ? "○" : "·"}</span>{h}
                  </button>
                );
              })}
            </div>
            <form
              className="mt-3 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const k = toKey(newHabit.trim().replace(/\s+/g, "-"));
                if (k) setBody(setHabit(body, k, true));
                setNewHabit("");
              }}
            >
              <input value={newHabit} onChange={(e) => setNewHabit(e.target.value)} placeholder="new habit" className="hud-input !py-1" />
              <button className="hud-btn hud-btn-alt !px-2" aria-label="Add habit"><Plus size={14} /></button>
            </form>
          </Panel>

          <Panel title="Syntax" kicker="?">
            <ul className="space-y-1 font-mono text-xs text-ink-2">
              <li><span className="text-tok-person">@Name</span> person · use - for spaces</li>
              <li><span className="text-tok-place">!Place</span> place</li>
              <li><span className="text-tok-tag">#tag</span> topic</li>
              <li><span className="text-tok-metric">key:value</span> metric (sleep:7.5h)</li>
              <li><span className="text-tok-habit">[x]habit</span> done · <span className="text-tok-habit">[ ]habit</span> missed</li>
              <li className="pt-1 text-ink-3">blank line = new moment · only things in the same paragraph get linked</li>
            </ul>
          </Panel>
        </div>
      </div>
    </>
  );
}
