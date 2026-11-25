import Link from "next/link";
import { segments, type Token } from "@/lib/parser";

const cls: Record<Token["type"], string> = {
  person: "text-tok-person underline decoration-dotted decoration-ink-3 underline-offset-4",
  place: "text-tok-place",
  tag: "text-tok-tag",
  metric: "text-tok-metric",
  habit: "text-tok-habit",
};

export function hrefFor(t: Token): string | null {
  if (t.type === "person") return `/people/${encodeURIComponent(t.key)}`;
  if (t.type === "place") return `/places/${encodeURIComponent(t.key)}`;
  if (t.type === "tag") return `/timeline?tag=${encodeURIComponent(t.key)}`;
  if (t.type === "metric") return `/metrics?m=${encodeURIComponent(t.key)}`;
  return null;
}

/** Renders diary text with linked, coloured tokens. */
export function TagText({ body, className = "" }: { body: string; className?: string }) {
  return (
    <div className={`whitespace-pre-wrap break-words leading-relaxed ${className}`}>
      {segments(body).map((s, i) => {
        if (!s.token) return <span key={i}>{s.text}</span>;
        const t = s.token;
        const href = hrefFor(t);
        // ~Name (only mentioned): same colour, dimmed, no dotted underline
        const c = t.type === "person" && !t.seen ? "text-tok-person opacity-60" : cls[t.type];
        return href ? (
          <Link key={i} href={href} title={t.type === "person" ? (t.seen ? "Seen" : "Mentioned") : undefined} className={`${c} hover:underline`}>{s.text}</Link>
        ) : (
          <span key={i} className={cls[t.type]}>{s.text}</span>
        );
      })}
    </div>
  );
}

/** Search snippet with ⟦hit⟧ markers turned into <mark>. */
export function Snippet({ text }: { text: string }) {
  const parts = text.split(/(⟦[^⟧]*⟧)/g);
  return (
    <span className="whitespace-pre-wrap">
      {parts.map((p, i) => (p.startsWith("⟦") ? <mark key={i} className="hud-hit">{p.slice(1, -1)}</mark> : <span key={i}>{p}</span>))}
    </span>
  );
}

/** One row of entity tokens: mood:8  @maya  !kissa-orbit  #connection */
export function TokenRow({
  people = [], places = [], tags = [], metrics = [], habits = [], className = "",
}: {
  people?: { key: string; name: string; seen?: boolean }[]; places?: { key: string; name: string }[]; tags?: string[];
  metrics?: { key: string; value: string }[]; habits?: { key: string; done: boolean }[]; className?: string;
}) {
  const slug = (n: string) => n.replace(/\s+/g, "-").toLowerCase();
  if (!people.length && !places.length && !tags.length && !metrics.length && !habits.length) return null;
  return (
    <div className={`flex flex-wrap gap-x-6 gap-y-1 text-[12px] ${className}`}>
      {metrics.map((m) => <Link key={m.key} href={`/metrics?m=${encodeURIComponent(m.key)}`} className="text-tok-metric hover:underline">{m.key}:{m.value}</Link>)}
      {people.map((p) => <Link key={p.key} href={`/people/${encodeURIComponent(p.key)}`} className={`text-tok-person hover:underline ${p.seen === false ? "opacity-60" : ""}`}>{p.seen === false ? "~" : "@"}{slug(p.name)}</Link>)}
      {places.map((p) => <Link key={p.key} href={`/places/${encodeURIComponent(p.key)}`} className="text-tok-place hover:underline">!{slug(p.name)}</Link>)}
      {tags.map((t) => <Link key={t} href={`/timeline?tag=${encodeURIComponent(t)}`} className="text-tok-tag hover:underline">#{t}</Link>)}
      {habits.map((h) => <span key={h.key} className={h.done ? "text-tok-habit" : "text-ink-3"}>[{h.done ? "x" : " "}]{h.key}</span>)}
    </div>
  );
}
