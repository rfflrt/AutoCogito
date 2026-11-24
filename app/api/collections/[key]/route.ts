import { NextResponse } from "next/server";
import { collectionDetail, deleteCollection, saveCollection } from "@/lib/repo";

type Ctx = { params: Promise<{ key: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  const key = decodeURIComponent((await params).key);
  if (!collectionDetail(key)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const b = await req.json();
  if (typeof b.name !== "string" || !b.name.trim()) return NextResponse.json({ error: "name required" }, { status: 400 });
  saveCollection({ key, name: b.name, description: String(b.description ?? ""), date_from: b.date_from, date_to: b.date_to });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_: Request, { params }: Ctx) {
  deleteCollection(decodeURIComponent((await params).key));
  return NextResponse.json({ ok: true });
}
