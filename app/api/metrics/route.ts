import { NextResponse } from "next/server";
import { deleteMetricDef, metricDefsInUse, saveMetricDef } from "@/lib/repo";

export async function GET() {
  return NextResponse.json(metricDefsInUse());
}

export async function PUT(req: Request) {
  const m = await req.json();
  if (typeof m.key !== "string" || !/^[a-z][a-z0-9_]*$/.test(m.key)) {
    return NextResponse.json({ error: "key must be lowercase letters, digits or _" }, { status: 400 });
  }
  const num = (v: unknown) => (v === "" || v === null || v === undefined ? null : Number(v));
  saveMetricDef({
    key: m.key, label: String(m.label || m.key), unit: String(m.unit ?? ""),
    type: ["number", "rating", "text"].includes(m.type) ? m.type : "number",
    min: num(m.min), max: num(m.max), higher_is_better: m.higher_is_better ? 1 : 0, pinned: m.pinned ? 1 : 0,
    ...(m.target !== undefined ? { target: num(m.target) } : {}),
    ...(m.sort !== undefined ? { sort: Number(m.sort) } : {}),
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const key = new URL(req.url).searchParams.get("key");
  if (key) deleteMetricDef(key);
  return NextResponse.json({ ok: true });
}
