import Link from "next/link";

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-full border font-display text-xs font-bold"
      style={{ width: size, height: size, borderColor: `hsl(${h} 80% 60% / 0.6)`, color: `hsl(${h} 85% 72%)`, background: `hsl(${h} 70% 40% / 0.12)`, boxShadow: `0 0 14px hsl(${h} 80% 60% / 0.2)` }}
    >
      {initials}
    </div>
  );
}

export function ChipList({ items }: { items: { label: string; n: number; href: string; cls: string }[] }) {
  if (!items.length) return <p className="text-sm text-ink-3">Nothing yet.</p>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((i) => (
        <Link key={i.href} href={i.href} className="hud-chip"><span className={i.cls}>{i.label}</span><span className="text-ink-3">{i.n}</span></Link>
      ))}
    </div>
  );
}
