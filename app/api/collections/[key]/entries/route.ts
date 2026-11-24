import { NextResponse } from "next/server";
import { getEntry, setEntryCollection } from "@/lib/repo";

/** Add (on: true) or remove an entry from a collection by hand. */
export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const key = decodeURIComponent((await params).key);
  const { entryId, on } = await req.json();
  if (!getEntry(Number(entryId))) return NextResponse.json({ error: "entry not found" }, { status: 404 });
  setEntryCollection(Number(entryId), key, !!on);
  return NextResponse.json({ ok: true });
}
