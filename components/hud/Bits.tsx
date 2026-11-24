import Link from "next/link";

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <div
      className="flex shrink-0 items-center justify-center border font-cond text-sm font-bold"
      style={{ width: size, height: size, borderColor: `hsl(${h} 45% 55% / 0.7)`, color: `hsl(${h} 55% 72%)`, background: `hsl(${h} 40% 30% / 0.15)` }}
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
