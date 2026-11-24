import { NextResponse } from "next/server";
import { entryCollections, listCollections, saveCollection } from "@/lib/repo";

/** GET: all collections, or ?entry=ID&date=YYYY-MM-DD for one entry's membership. POST: create. */
export async function GET(req: Request) {
  const u = new URL(req.url).searchParams;
  if (u.has("date")) return NextResponse.json(entryCollections(u.get("entry") ? Number(u.get("entry")) : null, u.get("date")!));
  return NextResponse.json(listCollections());
}

export async function POST(req: Request) {
  const b = await req.json();
  if (typeof b.name !== "string" || !b.name.trim()) return NextResponse.json({ error: "name required" }, { status: 400 });
  const key = saveCollection({ name: b.name, description: String(b.description ?? ""), date_from: b.date_from, date_to: b.date_to });
  return NextResponse.json({ key }, { status: 201 });
}
