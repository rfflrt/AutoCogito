import { NextResponse } from "next/server";
import { getEntry, listEntries, saveEntry } from "@/lib/repo";

export async function GET(req: Request) {
  const u = new URL(req.url).searchParams;
  return NextResponse.json(listEntries({
    q: u.get("q") ?? undefined, person: u.get("person") ?? undefined, place: u.get("place") ?? undefined,
    tag: u.get("tag") ?? undefined, from: u.get("from") ?? undefined, to: u.get("to") ?? undefined,
    limit: Number(u.get("limit") ?? 30), offset: Number(u.get("offset") ?? 0),
  }));
}

export async function POST(req: Request) {
  const { date, body } = await req.json();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || typeof body !== "string" || !body.trim()) {
    return NextResponse.json({ error: "date (YYYY-MM-DD) and non-empty body required" }, { status: 400 });
  }
  const id = saveEntry({ date, body });
  return NextResponse.json(getEntry(id), { status: 201 });
}
