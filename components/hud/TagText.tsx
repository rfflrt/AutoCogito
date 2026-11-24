import Link from "next/link";
import { segments, type Token } from "@/lib/parser";

const cls: Record<Token["type"], string> = {
  person: "text-tok-person font-semibold underline decoration-1 underline-offset-4",
  place: "text-tok-place font-semibold underline decoration-dotted decoration-1 underline-offset-4",
  tag: "text-tok-tag italic",
  metric: "text-tok-metric font-mono text-[0.9em]",
  habit: "text-tok-habit font-mono text-[0.9em]",
};

export function hrefFor(t: Token): string | null {
  if (t.type === "person") return `/people/${encodeURIComponent(t.key)}`;
  if (t.type === "place") return `/places/${encodeURIComponent(t.key)}`;
  if (t.type === "tag") return `/timeline?tag=${encodeURIComponent(t.key)}`;
  if (t.type === "metric") return `/metrics?m=${encodeURIComponent(t.key)}`;
  return null;
}

/** Renders diary text with linked, colored tokens. */
export function TagText({ body, className = "" }: { body: string; className?: string }) {
  return (
    <div className={`whitespace-pre-wrap break-words leading-relaxed ${className}`}>
      {segments(body).map((s, i) => {
        if (!s.token) return <span key={i}>{s.text}</span>;
        const t = s.token;
        if (t.type === "habit") {
          return (
            <span key={i} className={cls.habit}>
              {t.value ? "◉" : "○"} {t.name}
            </span>
          );
        }
        const href = hrefFor(t);
        return href ? (
          <Link key={i} href={href} className={`${cls[t.type]} hover:underline`}>{s.text}</Link>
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
