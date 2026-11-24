import { NextResponse } from "next/server";
import { deleteEntry, getEntry, saveEntry } from "@/lib/repo";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Ctx) {
  const e = getEntry(Number((await params).id));
  return e ? NextResponse.json(e) : NextResponse.json({ error: "not found" }, { status: 404 });
}

export async function PUT(req: Request, { params }: Ctx) {
  const id = Number((await params).id);
  const { date, body } = await req.json();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || typeof body !== "string" || !body.trim()) {
    return NextResponse.json({ error: "date (YYYY-MM-DD) and non-empty body required" }, { status: 400 });
  }
  if (!getEntry(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  saveEntry({ id, date, body });
  return NextResponse.json(getEntry(id));
}

export async function DELETE(_: Request, { params }: Ctx) {
  deleteEntry(Number((await params).id));
  return NextResponse.json({ ok: true });
}
